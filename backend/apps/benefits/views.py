import secrets
from decimal import Decimal
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsPlatformAdmin, get_user_profile, is_platform_admin
from apps.core.uploads import build_public_logo_response, validate_logo_upload
from apps.directory.models import AcademicUser, Enrollment
from apps.passport.services.jwt_signer import verify_passport_token
from .models import BenefitOffer, BenefitPartner, BenefitRedemption
from .serializers import (
    BenefitOfferSerializer,
    BenefitPartnerPublicSerializer,
    BenefitPartnerSerializer,
    BenefitRedemptionSerializer,
)


class BenefitPartnerViewSet(viewsets.ModelViewSet):
    """Parceiros globais do Clube de Benefícios e Serviços Digitais (gestão exclusiva Admin da Plataforma)."""
    queryset = BenefitPartner.objects.all()
    serializer_class = BenefitPartnerSerializer
    filterset_fields = ['category', 'partner_kind', 'is_active']

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticated()]
        return [IsPlatformAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if is_platform_admin(self.request.user):
            return qs
        profile = get_user_profile(self.request.user)
        if not profile or not profile.school_id or not profile.school.enable_benefits_club:
            return qs.none()
        qs = qs.filter(is_active=True)
        if profile.academic_user_id and profile.academic_user:
            role = profile.academic_user.role
            eligible_ids = [
                p.id for p in qs if not p.eligible_roles or role in p.eligible_roles
            ]
            return qs.filter(id__in=eligible_ids)
        return qs

    @action(detail=True, methods=['post'], url_path='rotate-api-key')
    def rotate_api_key(self, request, pk=None):
        """Gera uma nova chave de API do parceiro; restrito a administradores da plataforma."""
        partner = self.get_object()
        raw_key = partner.generate_api_key()
        partner.save(update_fields=['partner_api_key_hash'])
        return Response({'partner_id': str(partner.id), 'api_key': raw_key})


class BenefitOfferViewSet(viewsets.ModelViewSet):
    """Ofertas de benefícios e pacotes educativos em Kwanzas (gestão exclusiva Admin da Plataforma)."""
    queryset = BenefitOffer.objects.select_related('partner').all()
    serializer_class = BenefitOfferSerializer
    filterset_fields = ['partner', 'is_active']

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticated()]
        return [IsPlatformAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if is_platform_admin(self.request.user):
            return qs
        profile = get_user_profile(self.request.user)
        if not profile or not profile.school_id or not profile.school.enable_benefits_club:
            return qs.none()
        qs = qs.filter(is_active=True, partner__is_active=True)
        if profile.academic_user_id and profile.academic_user:
            role = profile.academic_user.role
            eligible_ids = [
                offer.id for offer in qs if not offer.partner.eligible_roles or role in offer.partner.eligible_roles
            ]
            return qs.filter(id__in=eligible_ids)
        return qs


class PublicBenefitsShowcaseAPIView(generics.ListAPIView):
    """Lista pública (sem dados privados) de parceiros e serviços digitais ativos e seus logótipos."""

    permission_classes = [AllowAny]
    throttle_scope = 'anon'
    serializer_class = BenefitPartnerPublicSerializer
    pagination_class = None

    def get_queryset(self):
        return BenefitPartner.objects.filter(is_active=True).order_by('-partner_kind', 'name')


class BenefitPartnerLogoView(APIView):
    """
    Upload direto (PNG, SVG, JPG, WebP) e entrega pública segura de logótipos de
    parceiros e serviços digitais académicos.
    """

    parser_classes = [MultiPartParser, FormParser]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def get(self, request, partner_id):
        partner = get_object_or_404(BenefitPartner, id=partner_id)
        if not partner.logo_file or not partner.logo_file.storage.exists(partner.logo_file.name):
            return Response({'detail': 'Logótipo do parceiro não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        return build_public_logo_response(partner.logo_file)

    def post(self, request, partner_id):
        partner = get_object_or_404(BenefitPartner, id=partner_id)
        uploaded = request.FILES.get('logo') or request.FILES.get('file')
        ok, error_msg = validate_logo_upload(uploaded, allow_svg=True)
        if not ok:
            return Response({'detail': error_msg}, status=status.HTTP_400_BAD_REQUEST)

        if partner.logo_file:
            partner.logo_file.delete(save=False)

        partner.logo_file = uploaded
        partner.logo_url = f'/api/v1/benefits/partners/{partner.id}/logo/?v={int(timezone.now().timestamp())}'
        partner.save(update_fields=['logo_file', 'logo_url', 'updated_at'])
        return Response(BenefitPartnerSerializer(partner).data, status=status.HTTP_200_OK)

    def delete(self, request, partner_id):
        partner = get_object_or_404(BenefitPartner, id=partner_id)
        if partner.logo_file:
            partner.logo_file.delete(save=False)
            partner.logo_file = None
        partner.logo_url = None
        partner.save(update_fields=['logo_file', 'logo_url', 'updated_at'])
        return Response(BenefitPartnerSerializer(partner).data, status=status.HTTP_200_OK)


class BenefitCatalogAPIView(generics.ListAPIView):
    """
    Catálogo filtrado para o utilizador autenticado (filtra por role STUDENT/TEACHER
    quando aplicável).
    """
    permission_classes = [IsAuthenticated]
    serializer_class = BenefitOfferSerializer
    pagination_class = None

    def get_queryset(self):
        qs = BenefitOffer.objects.select_related('partner').filter(is_active=True, partner__is_active=True)
        if is_platform_admin(self.request.user):
            return qs
        profile = get_user_profile(self.request.user)
        if not profile or not profile.school_id or not profile.school.enable_benefits_club:
            return qs.none()
        if profile.academic_user:
            role = profile.academic_user.role
            eligible_ids = [
                offer.id for offer in qs if not offer.partner.eligible_roles or role in offer.partner.eligible_roles
            ]
            return qs.filter(id__in=eligible_ids)
        return qs


class BenefitRedeemAPIView(APIView):
    """
    Resgate de benefício:
    1) Via Portal PWA (utilizador autenticado com AcademicUser ativo)
    2) Via POS Parceiro (cabeçalho X-Partner-Api-Key + passport_token QR Code)
    """
    permission_classes = [AllowAny]
    throttle_scope = 'partner_pos'

    def post(self, request):
        offer_id = request.data.get('offer_id')
        passport_token = _extract_passport_token(request.data.get('passport_token') or '')
        partner_key = request.META.get('HTTP_X_PARTNER_API_KEY', '').strip()

        offer = BenefitOffer.objects.select_related('partner').filter(
            id=offer_id, is_active=True, partner__is_active=True
        ).first()
        if not offer:
            return Response({'detail': 'Oferta de benefício não encontrada ou inativa.'}, status=status.HTTP_404_NOT_FOUND)

        academic_user = None
        verification_method = BenefitRedemption.VerificationMethod.PORTAL_ONLINE

        if partner_key:
            if not offer.partner.verify_api_key(partner_key):
                return Response({'detail': 'API Key do parceiro inválida.'}, status=status.HTTP_401_UNAUTHORIZED)
            if not passport_token:
                return Response({'detail': 'passport_token (QR Code) é obrigatório para validação POS.'}, status=status.HTTP_400_BAD_REQUEST)
            verification = verify_passport_token(passport_token)
            if not verification.get('is_valid'):
                return Response({'detail': verification.get('error', 'Cartão inválido ou suspenso.')}, status=status.HTTP_400_BAD_REQUEST)
            email = verification['student_info']['institutional_email']
            academic_user = AcademicUser.objects.select_related('school').filter(institutional_email=email).first()
            verification_method = BenefitRedemption.VerificationMethod.PARTNER_API
        else:
            if not request.user or not request.user.is_authenticated:
                return Response({'detail': 'Autenticação necessária para resgatar benefício.'}, status=status.HTTP_401_UNAUTHORIZED)
            if offer.price_aoa > Decimal('0.00'):
                return Response(
                    {
                        'detail': (
                            'Esta oferta é paga em Kwanzas. Conclua primeiro o pagamento via '
                            'Multicaixa Express ou KWiK para gerar o seu voucher.'
                        )
                    },
                    status=status.HTTP_402_PAYMENT_REQUIRED,
                )
            profile = get_user_profile(request.user)
            if not profile or not profile.academic_user_id:
                raise PermissionDenied('Apenas titulares académicos (Estudantes/Docentes) podem resgatar benefícios.')
            academic_user = AcademicUser.objects.select_related('school').filter(id=profile.academic_user_id).first()
            if academic_user and not academic_user.school.enable_benefits_club:
                return Response(
                    {'detail': 'O Clube de Benefícios não está ativo para esta instituição.'},
                    status=status.HTTP_403_FORBIDDEN,
                )

        if not academic_user or not academic_user.is_active:
            return Response({'detail': 'Conta académica inativa.'}, status=status.HTTP_403_FORBIDDEN)

        if offer.requires_active_enrollment:
            enrollment_error = _validate_active_enrollment(academic_user, is_voucher=False)
            if enrollment_error:
                return enrollment_error

        allowed_roles = offer.partner.eligible_roles or ['STUDENT', 'TEACHER']
        if academic_user.role not in allowed_roles:
            return Response(
                {'detail': f'Oferta exclusiva para perfis {", ".join(allowed_roles)}.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        voucher_code = f"EDULINK-{secrets.token_hex(4).upper()}"
        redemption = BenefitRedemption.objects.create(
            offer=offer,
            partner=offer.partner,
            user=academic_user,
            school=academic_user.school,
            verification_method=verification_method,
            voucher_code=voucher_code,
        )
        return Response(BenefitRedemptionSerializer(redemption).data, status=status.HTTP_201_CREATED)


class BenefitRedemptionViewSet(viewsets.ReadOnlyModelViewSet):
    """Histórico de resgates do utilizador autenticado ou da escola."""
    queryset = BenefitRedemption.objects.select_related('offer', 'partner', 'user', 'school').all()
    serializer_class = BenefitRedemptionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = super().get_queryset()
        if is_platform_admin(self.request.user):
            return qs
        profile = get_user_profile(self.request.user)
        if not profile or not profile.school_id or not profile.school.enable_benefits_club:
            return qs.none()
        if profile.academic_user_id:
            return qs.filter(user_id=profile.academic_user_id)
        return qs.filter(school_id=profile.school_id)


def _validate_active_enrollment(academic_user, *, is_voucher: bool = False) -> Response | None:
    """Garante matrícula ativa para resgates ou validações POS que exigem vínculo ativo."""
    latest = academic_user.enrollments.order_by('-academic_year', '-created_at').first()
    if not latest:
        detail = (
            'Voucher exige matrícula ativa na instituição.'
            if is_voucher
            else 'Benefício exige matrícula ativa na instituição.'
        )
        return Response({'detail': detail}, status=status.HTTP_403_FORBIDDEN)
    if latest.status == Enrollment.Status.SUSPENDED:
        detail = (
            'Matrícula suspensa: voucher bloqueado.'
            if is_voucher
            else 'Matrícula suspensa: benefício indisponível.'
        )
        return Response({'detail': detail}, status=status.HTTP_403_FORBIDDEN)
    if latest.status != Enrollment.Status.ACTIVE:
        detail = (
            'Vínculo académico sem matrícula ativa: voucher bloqueado.'
            if is_voucher
            else 'Vínculo académico sem matrícula ativa: benefício indisponível.'
        )
        return Response({'detail': detail}, status=status.HTTP_403_FORBIDDEN)
    return None


def _extract_passport_token(raw_value: str) -> str:
    """Aceita JWT direto ou URL completa gerada pelo QR do Passaporte (/verify?token=...)."""
    from urllib.parse import parse_qs, urlparse

    token_value = (raw_value or '').strip()
    if not token_value:
        return ''
    if token_value.startswith(('http://', 'https://', '/')) or 'token=' in token_value:
        parsed = urlparse(token_value)
        query_source = parsed.query or (token_value if 'token=' in token_value and '://' not in token_value else '')
        extracted = parse_qs(query_source).get('token')
        if extracted and extracted[0].strip():
            return extracted[0].strip()
    return token_value


def _authenticate_partner_api_key(request) -> BenefitPartner | None:
    import hashlib

    raw_key = request.META.get('HTTP_X_PARTNER_API_KEY', '').strip()
    if not raw_key:
        return None
    digest = hashlib.sha256(raw_key.encode('utf-8')).hexdigest()
    partner = BenefitPartner.objects.filter(is_active=True, partner_api_key_hash=digest).first()
    if partner and partner.verify_api_key(raw_key):
        return partner
    return None


class PartnerPOSPortalAPIView(APIView):
    """Sessão POS autenticada por `X-Partner-Api-Key` para balcões locais (/parceiro)."""

    permission_classes = [AllowAny]
    throttle_scope = 'partner_pos'

    def get(self, request):
        partner = _authenticate_partner_api_key(request)
        if not partner:
            return Response({'detail': 'API Key de parceiro inválida ou ausente.'}, status=status.HTTP_401_UNAUTHORIZED)

        offers = BenefitOffer.objects.filter(partner=partner, is_active=True)
        recent = BenefitRedemption.objects.select_related('offer', 'partner', 'user', 'school').filter(
            partner=partner
        )[:15]
        return Response({
            'partner': BenefitPartnerSerializer(partner).data,
            'offers': BenefitOfferSerializer(offers, many=True).data,
            'recent_redemptions': BenefitRedemptionSerializer(recent, many=True).data,
        })


class PartnerPOSVoucherVerifyAPIView(APIView):
    """Valida e marca uso único em loja física de um voucher EDULINK-XXXX emitido no Portal."""

    permission_classes = [AllowAny]
    throttle_scope = 'partner_pos'

    def post(self, request):
        partner = _authenticate_partner_api_key(request)
        if not partner:
            return Response({'detail': 'API Key de parceiro inválida ou ausente.'}, status=status.HTTP_401_UNAUTHORIZED)

        voucher_code = (request.data.get('voucher_code') or '').strip().upper()
        if not voucher_code:
            return Response({'detail': 'Indique o código do voucher.'}, status=status.HTTP_400_BAD_REQUEST)

        from django.db import transaction

        with transaction.atomic():
            redemption = (
                BenefitRedemption.objects.select_for_update()
                .select_related('offer', 'partner', 'user', 'school')
                .filter(voucher_code=voucher_code, partner=partner)
                .first()
            )
            if not redemption:
                return Response(
                    {'detail': 'Voucher não encontrado para este parceiro.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

            if redemption.status == BenefitRedemption.Status.CANCELLED:
                return Response(
                    {'detail': 'Este voucher foi cancelado e não pode ser utilizado.'},
                    status=status.HTTP_409_CONFLICT,
                )

            if redemption.redeemed_in_store_at is not None or redemption.status == BenefitRedemption.Status.USED:
                return Response(
                    {'detail': 'Este voucher já foi utilizado anteriormente em loja.'},
                    status=status.HTTP_409_CONFLICT,
                )

            if not redemption.user.is_active or not redemption.school.is_active:
                return Response(
                    {'detail': 'Titular académico ou instituição inativa.'},
                    status=status.HTTP_403_FORBIDDEN,
                )

            if redemption.offer.requires_active_enrollment:
                enrollment_error = _validate_active_enrollment(redemption.user, is_voucher=True)
                if enrollment_error:
                    return enrollment_error

            redemption.redeemed_in_store_at = timezone.now()
            redemption.status = BenefitRedemption.Status.USED
            redemption.save(update_fields=['redeemed_in_store_at', 'status', 'updated_at'])

        return Response(
            {'valid': True, 'redemption': BenefitRedemptionSerializer(redemption).data},
            status=status.HTTP_200_OK,
        )
