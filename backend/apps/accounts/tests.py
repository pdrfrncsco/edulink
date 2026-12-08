from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.benefits.models import BenefitOffer, BenefitPartner
from apps.directory.models import AcademicUser, Enrollment
from apps.tenants.models import School


class MultiTenantAuthAndIsolationTests(TestCase):
    def setUp(self):
        self.school_a = School.objects.create(
            name='Colégio Alpha',
            nif='5400000001',
            alvara_med_mescti='Alvará 001',
            domain='alpha.edu.ao',
            contact_email='sec@alpha.edu.ao',
        )
        self.school_b = School.objects.create(
            name='Colégio Beta',
            nif='5400000002',
            alvara_med_mescti='Alvará 002',
            domain='beta.edu.ao',
            contact_email='sec@beta.edu.ao',
        )
        self.student_b = AcademicUser.objects.create(
            school=self.school_b,
            full_name='Maria Beta',
            role=AcademicUser.Role.STUDENT,
            institutional_email='maria.beta@beta.edu.ao',
            bi_or_student_id='00998877LA001',
        )
        Enrollment.objects.create(
            user=self.student_b,
            school=self.school_b,
            academic_year='2026/2027',
            grade_class='10ª Classe',
            status=Enrollment.Status.ACTIVE,
        )

    def test_unauthenticated_access_is_blocked_with_401(self):
        anon = APIClient()
        self.assertEqual(anon.get('/api/v1/tenants/schools/').status_code, 401)
        self.assertEqual(anon.get('/api/v1/directory/users/').status_code, 401)
        self.assertEqual(anon.post('/api/v1/passport/issue/', {'user_id': str(self.student_b.id)}).status_code, 401)
        # Endpoint público do site institucional continua acessível
        self.assertEqual(anon.get('/api/v1/tenants/by-domain/?domain=alpha.edu.ao').status_code, 200)

    def test_secretary_registration_onboarding_and_cross_tenant_isolation(self):
        client = APIClient()
        reg_res = client.post(
            '/api/v1/auth/register-secretary/',
            {
                'full_name': 'Ana Secretaria',
                'email': 'ana@gamma.edu.ao',
                'password': 'StrongPassword2026!',
            },
            format='json',
        )
        self.assertEqual(reg_res.status_code, 201)
        token = reg_res.json()['access']
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # Onboarding vincula a nova escola ao perfil da secretaria
        onboard_res = client.post(
            '/api/v1/tenants/onboard/',
            {
                'name': 'Colégio Gamma',
                'nif': '5400000003',
                'alvara_med_mescti': 'Alvará 003',
                'domain': 'gamma.edu.ao',
                'contact_email': 'dir@gamma.edu.ao',
            },
            format='json',
        )
        self.assertEqual(onboard_res.status_code, 201)
        gamma_id = onboard_res.json()['school_id']

        # Secretaria Gamma só vê a escola Gamma e nunca os alunos da escola Beta
        schools_res = client.get('/api/v1/tenants/schools/')
        self.assertEqual(schools_res.status_code, 200)
        self.assertEqual([s['id'] for s in schools_res.json()['results']], [gamma_id])

        users_res = client.get('/api/v1/directory/users/')
        self.assertEqual(users_res.status_code, 200)
        self.assertEqual(users_res.json()['count'], 0)

        # Tentativa explícita de aceder/emitir cartão de estudante da escola Beta -> 403
        cross_passport = client.post(
            '/api/v1/passport/issue/',
            {'user_id': str(self.student_b.id)},
            format='json',
        )
        self.assertEqual(cross_passport.status_code, 403)

        # Tentativa de sincronizar escola Beta -> 403
        cross_sync = client.post(f'/api/v1/provisioning/sync-school/{self.school_b.id}/')
        self.assertEqual(cross_sync.status_code, 403)

    def test_academic_activation_login_and_passport_isolation(self):
        client = APIClient()
        act_res = client.post(
            '/api/v1/auth/activate-academic/',
            {
                'institutional_email': 'maria.beta@beta.edu.ao',
                'bi_or_student_id': '00998877LA001',
                'password': 'StudentPass2026!',
            },
            format='json',
        )
        self.assertEqual(act_res.status_code, 201)
        access = act_res.json()['access']
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')

        me_res = client.get('/api/v1/auth/me/')
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()['role'], UserProfile.Role.STUDENT)
        self.assertEqual(me_res.json()['academic_user']['enrollment_status'], 'ACTIVE')

        # Estudante não pode aceder ao directório administrativo
        self.assertEqual(client.get('/api/v1/directory/users/').status_code, 403)

        # Estudante emite o próprio Passaporte JWT
        issue_res = client.post('/api/v1/passport/issue/', {}, format='json')
        self.assertEqual(issue_res.status_code, 200)
        jwt_token = issue_res.json()['token']

        # Verificação pública do QR Code
        anon = APIClient()
        verify_res = anon.get(f'/api/v1/passport/verify/?token={jwt_token}')
        self.assertEqual(verify_res.status_code, 200)
        self.assertTrue(verify_res.json()['is_valid'])
        self.assertEqual(verify_res.json()['student_info']['school_domain'], 'beta.edu.ao')

        # Quando a matrícula passa para SUSPENDED, o QR Code deixa de ser válido em tempo real
        Enrollment.objects.filter(user=self.student_b).update(status=Enrollment.Status.SUSPENDED)
        verify_suspended = anon.get(f'/api/v1/passport/verify/?token={jwt_token}')
        self.assertEqual(verify_suspended.status_code, 400)
        self.assertFalse(verify_suspended.json()['is_valid'])

    def test_keycloak_sso_metadata_and_sync_isolation(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        from apps.accounts.services.keycloak_service import KeycloakAdminService

        sec_a = get_user_model().objects.create_user(username='sec_alpha_sso', password='Password123!')
        UserProfile.objects.create(user=sec_a, role=UserProfile.Role.SCHOOL_SECRETARY, school=self.school_a)

        client = APIClient()
        client.force_authenticate(user=sec_a)

        # Metadata SSO da própria escola Alpha
        meta_res = client.get(f'/api/v1/auth/sso-metadata/?school_id={self.school_a.id}')
        self.assertEqual(meta_res.status_code, 200)
        meta = meta_res.json()
        self.assertEqual(meta['school_domain'], 'alpha.edu.ao')
        self.assertIn('/realms/edulink/protocol/saml/descriptor', meta['saml_idp_metadata_url'])
        self.assertEqual(meta['canva_education_saml']['sp_entity_id'], 'https://www.canva.com')

        # Tentativa de ler metadados ou sincronizar escola Beta -> 403
        self.assertEqual(client.get(f'/api/v1/auth/sso-metadata/?school_id={self.school_b.id}').status_code, 403)
        self.assertEqual(client.post(f'/api/v1/auth/sync-keycloak/{self.school_b.id}/').status_code, 403)

        # Sync em modo sandbox para escola Alpha
        sync_res = client.post(f'/api/v1/auth/sync-keycloak/{self.school_a.id}/', {'sandbox': True}, format='json')
        self.assertEqual(sync_res.status_code, 200)
        self.assertTrue(sync_res.json()['sandbox'])

        # Teste unitário da Admin API real com mock HTTP
        with patch('apps.accounts.services.keycloak_service.requests.post') as mock_post, patch(
            'apps.accounts.services.keycloak_service.requests.request'
        ) as mock_req:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {'access_token': 'kc-tok'})
            mock_req.side_effect = [
                SimpleNamespace(status_code=200, content=b'[]', json=lambda: []),
                SimpleNamespace(status_code=201, content=b'', headers={'Location': 'http://keycloak/users/kc-u-1'}),
                SimpleNamespace(status_code=200, content=b'[{}]', json=lambda: [{'id': 'kc-u-1'}]),
                SimpleNamespace(status_code=204, content=b'', headers={}),
                SimpleNamespace(status_code=204, content=b'', headers={}),
            ]
            kc = KeycloakAdminService(admin_password='secret')
            created = kc.sync_academic_user(self.student_b)
            self.assertEqual(created['status'], 'CREATED')
            self.assertEqual(created['keycloak_id'], 'kc-u-1')
            disabled = kc.disable_user(self.student_b.institutional_email)
            self.assertEqual(disabled['status'], 'DISABLED')

        # Quando school.domain=None (demo), sync usa effective_site_host em vez de None
        demo_school = School.objects.create(
            name='Escola Demo Keycloak',
            nif='5400009988',
            alvara_med_mescti='Alvará 909',
            domain=None,
            preview_slug='demo-kc',
            contact_email='sec@demo-kc.edulink.ao',
        )
        demo_student = AcademicUser.objects.create(
            school=demo_school,
            full_name='Lucas Demo',
            role=AcademicUser.Role.STUDENT,
            institutional_email='lucas.demo@demo-kc.edulink.ao',
            bi_or_student_id='00998811LA100',
        )
        with patch('apps.accounts.services.keycloak_service.requests.post') as mock_post, patch(
            'apps.accounts.services.keycloak_service.requests.request'
        ) as mock_req:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {'access_token': 'kc-tok'})
            mock_req.side_effect = [
                SimpleNamespace(status_code=200, content=b'[]', json=lambda: []),
                SimpleNamespace(status_code=201, content=b'', headers={'Location': 'http://keycloak/users/kc-demo-1'}),
            ]
            kc = KeycloakAdminService(admin_password='secret')
            kc.sync_academic_user(demo_student)
            sent_payload = mock_req.call_args_list[1].kwargs['json']
            self.assertEqual(sent_payload['attributes']['school_domain'], ['demo-kc.edulink.ao'])

    def test_platform_admin_profiles_and_school_toggle_restrictions(self):
        sec_a = get_user_model().objects.create_user(username='sec_rbac_a', password='Password123!')
        sec_profile = UserProfile.objects.create(
            user=sec_a, role=UserProfile.Role.SCHOOL_SECRETARY, school=self.school_a
        )
        sec_client = APIClient()
        sec_client.force_authenticate(user=sec_a)

        # Secretaria não acede à consola global de perfis nem pode suspender/eliminar a escola
        self.assertEqual(sec_client.get('/api/v1/auth/profiles/').status_code, 403)
        self.assertEqual(sec_client.post(f'/api/v1/tenants/schools/{self.school_a.id}/toggle_active/').status_code, 403)
        self.assertEqual(sec_client.delete(f'/api/v1/tenants/schools/{self.school_a.id}/').status_code, 403)

        # Admin da Plataforma lista contas, atualiza vínculo e alterna estado da escola
        admin_user = get_user_model().objects.create_user(username='admin_rbac', password='Password123!')
        UserProfile.objects.create(user=admin_user, role=UserProfile.Role.PLATFORM_ADMIN)
        admin_client = APIClient()
        admin_client.force_authenticate(user=admin_user)

        profiles_res = admin_client.get('/api/v1/auth/profiles/')
        self.assertEqual(profiles_res.status_code, 200)
        patch_res = admin_client.patch(
            f'/api/v1/auth/profiles/{sec_profile.id}/',
            {'school': str(self.school_b.id)},
            format='json',
        )
        self.assertEqual(patch_res.status_code, 200)
        sec_profile.refresh_from_db()
        self.assertEqual(sec_profile.school_id, self.school_b.id)

        toggle_res = admin_client.post(f'/api/v1/tenants/schools/{self.school_a.id}/toggle_active/')
        self.assertEqual(toggle_res.status_code, 200)
        self.school_a.refresh_from_db()
        self.assertFalse(self.school_a.is_active)

    def test_bootstrap_edulink_command_is_idempotent_and_guards_production(self):
        with override_settings(DEBUG=False):
            with self.assertRaises(CommandError):
                call_command('bootstrap_edulink', '--admin-email', 'prod-ops@edulink.ao')

            call_command(
                'bootstrap_edulink',
                '--admin-email',
                'prod-ops@edulink.ao',
                '--admin-password',
                'EduLinkProd#2026',
            )
            # Reexecução idempotente não duplica parceiros nem ofertas
            call_command('bootstrap_edulink', '--admin-email', 'prod-ops@edulink.ao')

        ops_user = get_user_model().objects.get(email='prod-ops@edulink.ao')
        self.assertTrue(ops_user.is_superuser)
        self.assertEqual(ops_user.edulink_profile.role, UserProfile.Role.PLATFORM_ADMIN)
        self.assertIsNone(ops_user.edulink_profile.school)
        self.assertEqual(BenefitPartner.objects.count(), 5)
        self.assertEqual(BenefitOffer.objects.count(), 6)

    def test_password_reset_request_and_confirm_flow(self):
        from urllib.parse import parse_qs, urlparse
        from django.core import mail

        sec_user = get_user_model().objects.create_user(
            username='sec_reset@escola.ao',
            email='sec_reset@escola.ao',
            password='OldPassword#123',
        )
        UserProfile.objects.create(user=sec_user, role=UserProfile.Role.SCHOOL_SECRETARY, school=self.school_a)

        anon = APIClient()
        mail.outbox.clear()

        # Anti-enumeração: e-mail desconhecido devolve 200 sem enviar correio
        unknown_res = anon.post(
            '/api/v1/auth/password-reset/request/',
            {'email': 'nao-existe@edulink.ao', 'next_path': '/admin'},
            format='json',
        )
        self.assertEqual(unknown_res.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

        # Pedido válido envia e-mail com uid e token
        req_res = anon.post(
            '/api/v1/auth/password-reset/request/',
            {'email': 'sec_reset@escola.ao', 'next_path': '/admin'},
            format='json',
        )
        self.assertEqual(req_res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        link = next(line.strip() for line in body.splitlines() if '?uid=' in line)
        qs = parse_qs(urlparse(link).query)
        uid = qs['uid'][0]
        token = qs['token'][0]

        confirm_res = anon.post(
            '/api/v1/auth/password-reset/confirm/',
            {'uid': uid, 'token': token, 'new_password': 'NewStrongPass#2026'},
            format='json',
        )
        self.assertEqual(confirm_res.status_code, 200)

        # Token já usado não pode ser reutilizado
        reuse_res = anon.post(
            '/api/v1/auth/password-reset/confirm/',
            {'uid': uid, 'token': token, 'new_password': 'AnotherPass#2026'},
            format='json',
        )
        self.assertEqual(reuse_res.status_code, 400)

        # Login funciona apenas com a nova palavra-passe
        login_res = anon.post(
            '/api/v1/auth/login/',
            {'email': 'sec_reset@escola.ao', 'password': 'NewStrongPass#2026'},
            format='json',
        )
        self.assertEqual(login_res.status_code, 200)

    def test_public_endpoints_rate_limiting_enforced(self):
        from django.core.cache import cache

        cache.clear()
        self.addCleanup(cache.clear)
        anon = APIClient()

        # /auth/login/ tem limite auth_sensitive = 20/min
        for idx in range(20):
            res = anon.post('/api/v1/auth/login/', {}, format='json')
            self.assertNotEqual(res.status_code, 429, f'Bloqueado antes do limite na chamada {idx + 1}')
        throttled_auth = anon.post('/api/v1/auth/login/', {}, format='json')
        self.assertEqual(throttled_auth.status_code, 429)

        # /tenants/demo-leads/ POST tem limite public_lead = 10/hour, sem afetar GET do admin
        cache.clear()
        for idx in range(10):
            res = anon.post('/api/v1/tenants/demo-leads/', {}, format='json')
            self.assertNotEqual(res.status_code, 429, f'Lead bloqueado antes do limite na chamada {idx + 1}')
        throttled_lead = anon.post('/api/v1/tenants/demo-leads/', {}, format='json')
        self.assertEqual(throttled_lead.status_code, 429)

        admin_user = get_user_model().objects.create_user(username='admin_throttle', password='Password123!')
        UserProfile.objects.create(user=admin_user, role=UserProfile.Role.PLATFORM_ADMIN)
        admin_client = APIClient()
        admin_client.force_authenticate(user=admin_user)
        self.assertEqual(admin_client.get('/api/v1/tenants/demo-leads/').status_code, 200)

        # /passport/verify/ tem limite passport_verify = 60/min
        cache.clear()
        for idx in range(60):
            res = anon.get('/api/v1/passport/verify/')
            self.assertNotEqual(res.status_code, 429, f'Verify bloqueado antes do limite na chamada {idx + 1}')
        throttled_verify = anon.get('/api/v1/passport/verify/')
        self.assertEqual(throttled_verify.status_code, 429)

    def test_academic_activation_and_reset_sync_password_to_keycloak(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        from urllib.parse import parse_qs, urlparse
        from django.core import mail

        anon = APIClient()
        with override_settings(KEYCLOAK_ADMIN_PASSWORD='secret'):
            with patch('apps.accounts.services.keycloak_service.requests.post') as mock_post, patch(
                'apps.accounts.services.keycloak_service.requests.request'
            ) as mock_req:
                mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {'access_token': 'kc-tok'})
                mock_req.side_effect = [
                    SimpleNamespace(status_code=200, content=b'[]', json=lambda: []),
                    SimpleNamespace(status_code=201, content=b'', headers={'Location': 'http://keycloak/users/kc-b-1'}),
                    SimpleNamespace(status_code=204, content=b'', headers={}),
                ]
                with self.captureOnCommitCallbacks(execute=True):
                    act_res = anon.post(
                        '/api/v1/auth/activate-academic/',
                        {
                            'institutional_email': 'maria.beta@beta.edu.ao',
                            'bi_or_student_id': '00998877LA001',
                            'password': 'StudentPass2026!',
                        },
                        format='json',
                    )
                self.assertEqual(act_res.status_code, 201)
                self.assertEqual(mock_req.call_count, 3)
                reset_call = mock_req.call_args_list[2]
                self.assertEqual(reset_call.args[0], 'PUT')
                self.assertIn('/users/kc-b-1/reset-password', reset_call.args[1])
                self.assertEqual(
                    reset_call.kwargs['json'],
                    {'type': 'password', 'value': 'StudentPass2026!', 'temporary': False},
                )

            # Password reset para utilizador académico também sincroniza a nova senha no Keycloak
            mail.outbox.clear()
            req_res = anon.post(
                '/api/v1/auth/password-reset/request/',
                {'email': 'maria.beta@beta.edu.ao', 'next_path': '/portal'},
                format='json',
            )
            self.assertEqual(req_res.status_code, 200)
            link = next(line.strip() for line in mail.outbox[0].body.splitlines() if '?uid=' in line)
            qs = parse_qs(urlparse(link).query)

            with patch('apps.accounts.services.keycloak_service.requests.post') as mock_post, patch(
                'apps.accounts.services.keycloak_service.requests.request'
            ) as mock_req:
                mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {'access_token': 'kc-tok'})
                mock_req.side_effect = [
                    SimpleNamespace(status_code=200, content=b'[{}]', json=lambda: [{'id': 'kc-b-1'}]),
                    SimpleNamespace(status_code=204, content=b'', headers={}),
                    SimpleNamespace(status_code=204, content=b'', headers={}),
                ]
                with self.captureOnCommitCallbacks(execute=True):
                    confirm_res = anon.post(
                        '/api/v1/auth/password-reset/confirm/',
                        {
                            'uid': qs['uid'][0],
                            'token': qs['token'][0],
                            'new_password': 'NewStudentPass#2026',
                        },
                        format='json',
                    )
                self.assertEqual(confirm_res.status_code, 200)
                self.assertEqual(mock_req.call_count, 3)
                self.assertEqual(
                    mock_req.call_args_list[2].kwargs['json'],
                    {'type': 'password', 'value': 'NewStudentPass#2026', 'temporary': False},
                )

    def test_academic_activation_succeeds_even_if_keycloak_is_unreachable(self):
        from unittest.mock import patch
        import requests

        student_a = AcademicUser.objects.create(
            school=self.school_a,
            full_name='Pedro Alpha',
            role=AcademicUser.Role.TEACHER,
            institutional_email='pedro.alpha@alpha.edu.ao',
            bi_or_student_id='00112233LA009',
        )
        anon = APIClient()
        with override_settings(KEYCLOAK_ADMIN_PASSWORD='secret'):
            with patch(
                'apps.accounts.services.keycloak_service.requests.post',
                side_effect=requests.ConnectionError('Keycloak offline'),
            ):
                with self.captureOnCommitCallbacks(execute=True):
                    res = anon.post(
                        '/api/v1/auth/activate-academic/',
                        {
                            'institutional_email': student_a.institutional_email,
                            'bi_or_student_id': student_a.bi_or_student_id,
                            'password': 'TeacherPass#2026',
                        },
                        format='json',
                    )
                self.assertEqual(res.status_code, 201)
                self.assertTrue(get_user_model().objects.filter(email=student_a.institutional_email).exists())

    def test_login_with_stale_session_cookie_and_proxy_origin_does_not_fail_csrf(self):
        user = get_user_model().objects.create_user(
            username='csrf_test@alpha.edu.ao',
            email='csrf_test@alpha.edu.ao',
            password='Password123!',
        )
        UserProfile.objects.create(user=user, role=UserProfile.Role.SCHOOL_SECRETARY, school=self.school_a)

        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_client.cookies['sessionid'] = 'stale-django-admin-session'
        csrf_client.cookies['csrftoken'] = 'stale-csrf-token'
        res = csrf_client.post(
            '/api/v1/auth/login/',
            {'email': 'csrf_test@alpha.edu.ao', 'password': 'Password123!'},
            format='json',
            HTTP_ORIGIN='http://localhost:3000',
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn('access', res.json())
