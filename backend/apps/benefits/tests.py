from decimal import Decimal
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.benefits.models import BenefitOffer, BenefitPartner, BenefitRedemption
from apps.directory.models import AcademicUser, Enrollment
from apps.passport.services.jwt_signer import generate_passport_token
from apps.tenants.models import School


class BenefitsClubTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name='Instituto Médio Politécnico de Viana',
            nif='5403005566',
            alvara_med_mescti='Alvará 303/2026',
            domain='impviana.edu.ao',
            contact_email='sec@impviana.edu.ao',
            enable_benefits_club=True,
        )
        self.student_acc = AcademicUser.objects.create(
            school=self.school,
            full_name='Kiluanji Domingos',
            role=AcademicUser.Role.STUDENT,
            institutional_email='kiluanji.domingos@impviana.edu.ao',
            bi_or_student_id='00112233LA009',
        )
        self.student_enroll = Enrollment.objects.create(
            user=self.student_acc,
            school=self.school,
            academic_year='2026/2027',
            grade_class='11ª Classe - Eletrónica',
            status=Enrollment.Status.ACTIVE,
        )
        self.student_login = get_user_model().objects.create_user(username='kiluanji', password='Password123!')
        UserProfile.objects.create(
            user=self.student_login,
            role=UserProfile.Role.STUDENT,
            school=self.school,
            academic_user=self.student_acc,
        )

        self.teacher_acc = AcademicUser.objects.create(
            school=self.school,
            full_name='Prof. Esperança Mateus',
            role=AcademicUser.Role.TEACHER,
            institutional_email='esperanca.mateus@impviana.edu.ao',
            bi_or_student_id='00998877LA001',
        )
        self.teacher_login = get_user_model().objects.create_user(username='esperanca', password='Password123!')
        UserProfile.objects.create(
            user=self.teacher_login,
            role=UserProfile.Role.TEACHER,
            school=self.school,
            academic_user=self.teacher_acc,
        )

        self.partner_books = BenefitPartner.objects.create(
            name='Livraria Lello Angola',
            category=BenefitPartner.Category.BOOKSTORE,
            discount_label='25% em Manuais Escolares',
            eligible_roles=['STUDENT', 'TEACHER'],
        )
        self.partner_key = self.partner_books.generate_api_key()
        self.partner_books.save()

        self.partner_teacher_bank = BenefitPartner.objects.create(
            name='Banco BAI Docente',
            category=BenefitPartner.Category.BANKING,
            discount_label='Conta Salário Isenta de Taxas',
            eligible_roles=['TEACHER'],
        )

        self.offer_free = BenefitOffer.objects.create(
            partner=self.partner_books,
            title='Desconto 25% Balcão Luanda',
            promo_code='LELLO-EDULINK25',
            price_aoa=Decimal('0.00'),
        )
        self.offer_teacher = BenefitOffer.objects.create(
            partner=self.partner_teacher_bank,
            title='Crédito Equipamento Docente',
            price_aoa=Decimal('0.00'),
        )
        self.offer_paid = BenefitOffer.objects.create(
            partner=self.partner_books,
            title='Kit Manuais Premium',
            price_aoa=Decimal('15000.00'),
        )

    def test_catalog_filters_by_academic_role(self):
        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)
        res = student_client.get('/api/v1/benefits/catalog/')
        self.assertEqual(res.status_code, 200)
        titles = [item['title'] for item in res.json()]
        self.assertIn('Desconto 25% Balcão Luanda', titles)
        self.assertNotIn('Crédito Equipamento Docente', titles)

        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher_login)
        t_res = teacher_client.get('/api/v1/benefits/catalog/')
        self.assertEqual(t_res.status_code, 200)
        t_titles = [item['title'] for item in t_res.json()]
        self.assertIn('Crédito Equipamento Docente', t_titles)

    def test_portal_and_partner_pos_qr_redemption_respects_suspension(self):
        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)

        # Estudante resgata voucher online
        redeem_res = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id)},
            format='json',
        )
        self.assertEqual(redeem_res.status_code, 201)
        self.assertTrue(redeem_res.json()['voucher_code'].startswith('EDULINK-'))

        # Parceiro valida QR Code via API Key no balcão (POS)
        anon = APIClient()
        token = generate_passport_token(self.student_acc, self.student_enroll)

        bad_key_res = anon.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id), 'passport_token': token},
            format='json',
            HTTP_X_PARTNER_API_KEY='edulink_partner_invalida',
        )
        self.assertEqual(bad_key_res.status_code, 401)

        pos_res = anon.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id), 'passport_token': token},
            format='json',
            HTTP_X_PARTNER_API_KEY=self.partner_key,
        )
        self.assertEqual(pos_res.status_code, 201)
        self.assertEqual(pos_res.json()['verification_method'], BenefitRedemption.VerificationMethod.PARTNER_API)

        # Suspensão da matrícula bloqueia tanto resgate online quanto POS
        self.student_enroll.status = Enrollment.Status.SUSPENDED
        self.student_enroll.save(update_fields=['status'])

        blocked_online = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id)},
            format='json',
        )
        self.assertEqual(blocked_online.status_code, 403)

    def test_paid_offer_cannot_be_redeemed_without_payment(self):
        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)
        res = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_paid.id)},
            format='json',
        )
        self.assertEqual(res.status_code, 402)

    def test_only_platform_admin_can_manage_global_partners_offers_and_pos_keys(self):
        sec_user = get_user_model().objects.create_user(username='sec_ben', password='Password123!')
        UserProfile.objects.create(user=sec_user, role=UserProfile.Role.SCHOOL_SECRETARY, school=self.school)
        sec_client = APIClient()
        sec_client.force_authenticate(user=sec_user)

        # Secretaria pode consultar parceiros/ofertas mas não criar/alterar nem gerar chaves POS
        self.assertEqual(sec_client.get('/api/v1/benefits/partners/').status_code, 200)
        self.assertEqual(
            sec_client.post(
                '/api/v1/benefits/partners/',
                {'name': 'Africell Edu', 'category': 'TELECOM', 'discount_label': '10GB'},
                format='json',
            ).status_code,
            403,
        )
        self.assertEqual(
            sec_client.post(
                '/api/v1/benefits/offers/',
                {'partner': str(self.partner_books.id), 'title': 'Invasão', 'price_aoa': '0.00'},
                format='json',
            ).status_code,
            403,
        )
        self.assertEqual(
            sec_client.post(f'/api/v1/benefits/partners/{self.partner_books.id}/rotate-api-key/').status_code,
            403,
        )

        # Administrador da Plataforma consegue gerir parceiros, ofertas e API keys POS
        admin_user = get_user_model().objects.create_user(username='admin_ben', password='Password123!')
        UserProfile.objects.create(user=admin_user, role=UserProfile.Role.PLATFORM_ADMIN)
        admin_client = APIClient()
        admin_client.force_authenticate(user=admin_user)

        create_partner = admin_client.post(
            '/api/v1/benefits/partners/',
            {'name': 'Africell Educação', 'category': 'TELECOM', 'discount_label': 'Dados Grátis'},
            format='json',
        )
        self.assertEqual(create_partner.status_code, 201)
        new_pid = create_partner.json()['id']
        rot_res = admin_client.post(f'/api/v1/benefits/partners/{new_pid}/rotate-api-key/')
        self.assertEqual(rot_res.status_code, 200)
        self.assertTrue(rot_res.json()['api_key'].startswith('edulink_partner_'))

    def test_partner_pos_portal_and_single_use_voucher_validation(self):
        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)
        redeem_res = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id)},
            format='json',
        )
        voucher = redeem_res.json()['voucher_code']

        anon = APIClient()
        self.assertEqual(anon.get('/api/v1/benefits/pos/partner/').status_code, 401)
        pos_session = anon.get('/api/v1/benefits/pos/partner/', HTTP_X_PARTNER_API_KEY=self.partner_key)
        self.assertEqual(pos_session.status_code, 200)
        self.assertEqual(pos_session.json()['partner']['name'], self.partner_books.name)

        # Primeira validação em loja funciona; segunda devolve 409 Conflict
        val_res = anon.post(
            '/api/v1/benefits/pos/validate-voucher/',
            {'voucher_code': voucher},
            format='json',
            HTTP_X_PARTNER_API_KEY=self.partner_key,
        )
        self.assertEqual(val_res.status_code, 200)
        self.assertIsNotNone(val_res.json()['redemption']['redeemed_in_store_at'])

        dup_res = anon.post(
            '/api/v1/benefits/pos/validate-voucher/',
            {'voucher_code': voucher},
            format='json',
            HTTP_X_PARTNER_API_KEY=self.partner_key,
        )
        self.assertEqual(dup_res.status_code, 409)

    def test_requires_active_enrollment_blocks_missing_and_graduated_on_redeem_and_pos_validate(self):
        # Docente sem matrícula registada não pode resgatar oferta com matrícula ativa obrigatória
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher_login)
        no_enroll_res = teacher_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_teacher.id)},
            format='json',
        )
        self.assertEqual(no_enroll_res.status_code, 403)

        # Estudante resgata com matrícula ativa; após concluir (GRADUATED), perde resgate e validação POS
        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)
        redeem_res = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id)},
            format='json',
        )
        self.assertEqual(redeem_res.status_code, 201)
        voucher = redeem_res.json()['voucher_code']

        self.student_enroll.status = Enrollment.Status.GRADUATED
        self.student_enroll.save(update_fields=['status'])

        grad_redeem = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id)},
            format='json',
        )
        self.assertEqual(grad_redeem.status_code, 403)

        anon = APIClient()
        grad_pos = anon.post(
            '/api/v1/benefits/pos/validate-voucher/',
            {'voucher_code': voucher},
            format='json',
            HTTP_X_PARTNER_API_KEY=self.partner_key,
        )
        self.assertEqual(grad_pos.status_code, 403)

    def test_pos_redeem_accepts_passport_verify_url_payload(self):
        anon = APIClient()
        token = generate_passport_token(self.student_acc, self.student_enroll)
        qr_url = f'https://edulink.ao/verify?token={token}'

        pos_res = anon.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id), 'passport_token': qr_url},
            format='json',
            HTTP_X_PARTNER_API_KEY=self.partner_key,
        )
        self.assertEqual(pos_res.status_code, 201)
        self.assertEqual(pos_res.json()['verification_method'], BenefitRedemption.VerificationMethod.PARTNER_API)

    def test_partner_and_digital_service_logo_upload_validation_and_public_showcase(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        admin_user = get_user_model().objects.create_user(username='ops_benefits_admin', password='Password123!')
        UserProfile.objects.create(user=admin_user, role=UserProfile.Role.PLATFORM_ADMIN)

        admin_client = APIClient()
        admin_client.force_authenticate(user=admin_user)

        create_service_res = admin_client.post(
            '/api/v1/benefits/partners/',
            {
                'name': 'Google Workspace for Education',
                'partner_kind': BenefitPartner.PartnerKind.DIGITAL_SERVICE,
                'service_key': 'google_workspace',
                'category': BenefitPartner.Category.SOFTWARE,
                'discount_label': 'Licenciamento Institucional Gratuito',
                'eligible_roles': ['STUDENT', 'TEACHER'],
                'website_url': 'https://edu.google.com',
            },
            format='json',
        )
        self.assertEqual(create_service_res.status_code, 201)
        service_id = create_service_res.json()['id']

        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)
        png_bytes = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' + b'\x00' * 16
        forbidden_upload = student_client.post(
            f'/api/v1/benefits/partners/{service_id}/logo/',
            {'logo': SimpleUploadedFile('forbidden.png', png_bytes, content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(forbidden_upload.status_code, 403)

        xss_svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        bad_svg_res = admin_client.post(
            f'/api/v1/benefits/partners/{service_id}/logo/',
            {'logo': SimpleUploadedFile('xss.svg', xss_svg, content_type='image/svg+xml')},
            format='multipart',
        )
        self.assertEqual(bad_svg_res.status_code, 400)

        clean_svg = (
            b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
            b'<rect width="24" height="24" rx="6" fill="#0F766E"/></svg>'
        )
        svg_res = admin_client.post(
            f'/api/v1/benefits/partners/{service_id}/logo/',
            {'logo': SimpleUploadedFile('workspace.svg', clean_svg, content_type='image/svg+xml')},
            format='multipart',
        )
        self.assertEqual(svg_res.status_code, 200)
        self.assertIn(f'/api/v1/benefits/partners/{service_id}/logo/', svg_res.json()['logo_url'])

        png_res = admin_client.post(
            f'/api/v1/benefits/partners/{self.partner_books.id}/logo/',
            {'logo': SimpleUploadedFile('lello.png', png_bytes, content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(png_res.status_code, 200)
        self.assertTrue(png_res.json()['has_api_key'])

        anon = APIClient()
        get_svg = anon.get(f'/api/v1/benefits/partners/{service_id}/logo/')
        self.assertEqual(get_svg.status_code, 200)
        self.assertEqual(get_svg['X-Content-Type-Options'], 'nosniff')
        self.assertIn("default-src 'none'", get_svg['Content-Security-Policy'])
        svg_payload = b''.join(get_svg.streaming_content)
        if getattr(get_svg, 'file_to_stream', None) and not get_svg.file_to_stream.closed:
            get_svg.file_to_stream.close()
        self.assertIn(b'<svg', svg_payload)

        showcase = anon.get('/api/v1/benefits/public-showcase/')
        self.assertEqual(showcase.status_code, 200)
        items = showcase.json()
        ws_item = next(item for item in items if item['id'] == service_id)
        self.assertEqual(ws_item['partner_kind'], BenefitPartner.PartnerKind.DIGITAL_SERVICE)
        self.assertEqual(ws_item['service_key'], 'google_workspace')
        self.assertIn(f'/api/v1/benefits/partners/{service_id}/logo/', ws_item['logo_url'])

        cat_res = student_client.get('/api/v1/benefits/catalog/')
        self.assertEqual(cat_res.status_code, 200)
        lello_offer = next(item for item in cat_res.json() if item['id'] == str(self.offer_free.id))
        self.assertIn(f'/api/v1/benefits/partners/{self.partner_books.id}/logo/', lello_offer['partner_logo_url'])

        redeem_res = student_client.post('/api/v1/benefits/redeem/', {'offer_id': str(self.offer_free.id)}, format='json')
        self.assertEqual(redeem_res.status_code, 201)
        self.assertIn(
            f'/api/v1/benefits/partners/{self.partner_books.id}/logo/',
            redeem_res.json()['partner_logo_url'],
        )

        del_res = admin_client.delete(f'/api/v1/benefits/partners/{service_id}/logo/')
        self.assertEqual(del_res.status_code, 200)
        self.assertIsNone(del_res.json()['logo_url'])
        self.assertEqual(admin_client.delete(f'/api/v1/benefits/partners/{self.partner_books.id}/logo/').status_code, 200)

    def test_cors_preflight_allows_x_partner_api_key_header(self):
        anon = APIClient()
        res = anon.options(
            '/api/v1/benefits/pos/partner/',
            HTTP_ORIGIN='http://localhost:3000',
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='GET',
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS='x-partner-api-key',
        )
        self.assertIn(res.status_code, (200, 204))
        allow_headers = res.headers.get('Access-Control-Allow-Headers', '').lower()
        self.assertIn('x-partner-api-key', allow_headers)

    def test_benefits_catalog_and_portal_redeem_blocked_when_flag_disabled(self):
        self.school.enable_benefits_club = False
        self.school.save(update_fields=['enable_benefits_club'])

        student_client = APIClient()
        student_client.force_authenticate(user=self.student_login)

        cat_res = student_client.get('/api/v1/benefits/catalog/')
        self.assertEqual(cat_res.status_code, 200)
        self.assertEqual(cat_res.json(), [])

        redeem_res = student_client.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id)},
            format='json',
        )
        self.assertEqual(redeem_res.status_code, 403)

        # Parceiro POS presencial continua a validar cartão QR válido
        anon = APIClient()
        token = generate_passport_token(self.student_acc, self.student_enroll)
        pos_res = anon.post(
            '/api/v1/benefits/redeem/',
            {'offer_id': str(self.offer_free.id), 'passport_token': token},
            format='json',
            HTTP_X_PARTNER_API_KEY=self.partner_key,
        )
        self.assertEqual(pos_res.status_code, 201)
