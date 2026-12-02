from rest_framework import serializers
from .models import BenefitOffer, BenefitPartner, BenefitRedemption


class BenefitPartnerSerializer(serializers.ModelSerializer):
    partner_kind_label = serializers.CharField(source='get_partner_kind_display', read_only=True)
    has_api_key = serializers.SerializerMethodField()

    class Meta:
        model = BenefitPartner
        fields = [
            'id',
            'name',
            'partner_kind',
            'partner_kind_label',
            'service_key',
            'category',
            'description',
            'discount_label',
            'eligible_roles',
            'website_url',
            'logo_url',
            'has_api_key',
            'is_active',
            'created_at',
        ]

    def get_has_api_key(self, obj) -> bool:
        return bool(obj.partner_api_key_hash)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['logo_url'] = instance.effective_logo_url
        return data


class BenefitPartnerPublicSerializer(serializers.ModelSerializer):
    """Projeção pública para exibir logótipos de serviços digitais e parceiros na Landing e nos sites escolares."""

    class Meta:
        model = BenefitPartner
        fields = [
            'id',
            'name',
            'partner_kind',
            'service_key',
            'category',
            'discount_label',
            'website_url',
            'logo_url',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['logo_url'] = instance.effective_logo_url
        return data


class BenefitOfferSerializer(serializers.ModelSerializer):
    partner_name = serializers.ReadOnlyField(source='partner.name')
    partner_kind = serializers.ReadOnlyField(source='partner.partner_kind')
    partner_service_key = serializers.ReadOnlyField(source='partner.service_key')
    partner_logo_url = serializers.SerializerMethodField()
    partner_category = serializers.ReadOnlyField(source='partner.category')
    discount_label = serializers.ReadOnlyField(source='partner.discount_label')
    eligible_roles = serializers.ReadOnlyField(source='partner.eligible_roles')

    class Meta:
        model = BenefitOffer
        fields = [
            'id',
            'partner',
            'partner_name',
            'partner_kind',
            'partner_service_key',
            'partner_logo_url',
            'partner_category',
            'discount_label',
            'eligible_roles',
            'title',
            'promo_code',
            'price_aoa',
            'requires_active_enrollment',
            'is_active',
        ]

    def get_partner_logo_url(self, obj) -> str | None:
        return obj.partner.effective_logo_url if obj.partner_id else None


class BenefitRedemptionSerializer(serializers.ModelSerializer):
    offer_title = serializers.ReadOnlyField(source='offer.title')
    partner_name = serializers.ReadOnlyField(source='partner.name')
    partner_logo_url = serializers.SerializerMethodField()
    user_email = serializers.ReadOnlyField(source='user.institutional_email')
    school_name = serializers.ReadOnlyField(source='school.name')

    class Meta:
        model = BenefitRedemption
        fields = [
            'id',
            'offer',
            'offer_title',
            'partner',
            'partner_name',
            'partner_logo_url',
            'user',
            'user_email',
            'school',
            'school_name',
            'verification_method',
            'voucher_code',
            'status',
            'redeemed_at',
            'redeemed_in_store_at',
        ]

    def get_partner_logo_url(self, obj) -> str | None:
        return obj.partner.effective_logo_url if obj.partner_id else None
