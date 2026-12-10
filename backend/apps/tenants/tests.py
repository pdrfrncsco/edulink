from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.tenants.models import School


class TLSDomainCheckTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.active_school = School.objects.create(
            name='Colégio Ativo',
            nif='5411111111',
            alvara_med_mescti='Alvará 101',
            domain='ativo.edu.ao',
            contact_email='dir@ativo.edu.ao',
            is_active=True,
        )
        self.inactive_school = School.objects.create(
            name='Colégio Inativo',
            nif='5422222222',
            alvara_med_mescti='Alvará 102',
            domain='inativo.edu.ao',
            contact_email='dir@inativo.edu.ao',
            is_active=False,
        )

    def test_tls_check_allows_active_school_www_and_platform_domains(self):
        self.assertEqual(self.client.get('/api/v1/tenants/tls-check/?domain=ativo.edu.ao').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/tenants/tls-check/?domain=www.ativo.edu.ao').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/tenants/tls-check/?domain=portal.edulink.ao').status_code, 200)

    def test_tls_check_blocks_inactive_unknown_and_empty_domains(self):
        self.assertEqual(self.client.get('/api/v1/tenants/tls-check/?domain=inativo.edu.ao').status_code, 403)
        self.assertEqual(self.client.get('/api/v1/tenants/tls-check/?domain=invasor.com').status_code, 403)
        self.assertEqual(self.client.get('/api/v1/tenants/tls-check/').status_code, 403)
        # Bare slug sem domínio completo continua bloqueado no endpoint de TLS do Caddy
        self.assertEqual(
            self.client.get(f'/api/v1/tenants/tls-check/?domain={self.active_school.preview_slug}').status_code,
            403,
        )

    def test_public_by_domain_resolves_preview_slug_localhost_and_bare_slug(self):
        slug = self.active_school.preview_slug
        for candidate in (
            'ativo.edu.ao',
            f'{slug}.edulink.ao',
            f'{slug}.localhost',
            slug,
        ):
            res = self.client.get(f'/api/v1/tenants/by-domain/?domain={candidate}')
            self.assertEqual(res.status_code, 200, msg=f'Falhou para {candidate}')
            self.assertEqual(res.json()['id'], str(self.active_school.id))


class Sprint2OnboardingPipelineDomainNullTests(TestCase):
    """Testes Sprint 2: revisão documental, feature flags, pipeline, CSV/DNS sem domínio oficial."""

    def setUp(self):
        import shutil
        import tempfile
        from django.contrib.auth import get_user_model
        from apps.accounts.models import UserProfile

        self._media_tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self._media_tmp, True)

        self.school = School.objects.create(
            name='Colégio Demo Piloto',
            nif='5409988776',
            alvara_med_mescti='Alvará 900/2026',
            domain=None,
            preview_slug='colegio-demo-piloto',
            contact_email='sec@colegio-demo-piloto.edulink.ao',
            is_active=True,
        )

        User = get_user_model()
        self.secretary = User.objects.create_user(username='sec_demo_sp2', password='Password123!')
        UserProfile.objects.create(
            user=self.secretary,
            role=UserProfile.Role.SCHOOL_SECRETARY,
            school=self.school,
        )
        self.platform_admin = User.objects.create_user(username='ops_admin_sp2', password='Password123!')
        UserProfile.objects.create(
            user=self.platform_admin,
            role=UserProfile.Role.PLATFORM_ADMIN,
        )

    def test_document_upload_review_rbac_pipeline_and_flags(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from rest_framework.test import APIClient
        from apps.tenants.models import OnboardingDocument

        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        admin_client = APIClient()
        admin_client.force_authenticate(user=self.platform_admin)

        with override_settings(PRIVATE_STORAGE_ROOT=self._media_tmp, MEDIA_ROOT=self._media_tmp):
            pdf = SimpleUploadedFile(
                'alvara.pdf',
                b'%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF',
                content_type='application/pdf',
            )
            up_res = sec_client.post(
                f'/api/v1/tenants/{self.school.id}/documents/',
                {'doc_type': OnboardingDocument.DocumentType.ALVARA_MED_MESCTI, 'file': pdf},
                format='multipart',
            )
        self.assertEqual(up_res.status_code, 201)
        doc_data = up_res.json()
        doc_id = doc_data['id']
        self.assertNotIn('/media/', doc_data['file'])
        self.assertTrue(doc_data['download_path'].endswith(f'/documents/{doc_id}/download/'))

        # Download privado exige autenticação e pertence à escola
        with override_settings(PRIVATE_STORAGE_ROOT=self._media_tmp):
            anon = APIClient()
            self.assertEqual(
                anon.get(f'/api/v1/tenants/{self.school.id}/documents/{doc_id}/download/').status_code,
                401,
            )
            other_school = School.objects.create(
                name='Outra Escola Isolada',
                nif='5409988111',
                alvara_med_mescti='Alvará 901/2026',
                contact_email='sec@outra.edulink.ao',
            )
            other_sec = get_user_model().objects.create_user(username='sec_other_doc', password='Password123!')
            UserProfile.objects.create(user=other_sec, role=UserProfile.Role.SCHOOL_SECRETARY, school=other_school)
            other_client = APIClient()
            other_client.force_authenticate(user=other_sec)
            self.assertEqual(
                other_client.get(f'/api/v1/tenants/{self.school.id}/documents/{doc_id}/download/').status_code,
                403,
            )

            dl_res = sec_client.get(f'/api/v1/tenants/{self.school.id}/documents/{doc_id}/download/')
            self.assertEqual(dl_res.status_code, 200)
            self.assertEqual(dl_res['X-Content-Type-Options'], 'nosniff')
            self.assertEqual(dl_res['Cache-Control'], 'private, no-store')
            self.assertIn(b'%PDF-1.4', b''.join(dl_res.streaming_content))

        # Secretaria não pode aprovar o próprio documento (403)
        self.assertEqual(
            sec_client.post(
                f'/api/v1/tenants/{self.school.id}/documents/{doc_id}/review/',
                {'status': OnboardingDocument.ReviewStatus.APPROVED},
                format='json',
            ).status_code,
            403,
        )

        # Secretaria não pode ativar flags nem alterar estados de pipeline manualmente
        sec_patch = sec_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {
                'enable_erp_sync': True,
                'dns_status': School.SetupStage.APPROVED,
                'phone': '+244923000111',
            },
            format='json',
        )
        self.assertEqual(sec_patch.status_code, 200)
        self.school.refresh_from_db()
        self.assertFalse(self.school.enable_erp_sync)
        self.assertEqual(self.school.dns_status, School.SetupStage.PENDING_DOCS)
        self.assertEqual(self.school.phone, '+244923000111')

        # PLATFORM_ADMIN pode rejeitar, aprovar e controlar flags/pipeline/domínio
        rej_res = admin_client.post(
            f'/api/v1/tenants/{self.school.id}/documents/{doc_id}/review/',
            {'status': OnboardingDocument.ReviewStatus.REJECTED, 'review_notes': 'Documento ilegível.'},
            format='json',
        )
        self.assertEqual(rej_res.status_code, 200)
        self.assertEqual(rej_res.json()['status'], OnboardingDocument.ReviewStatus.REJECTED)

        app_res = admin_client.post(
            f'/api/v1/tenants/{self.school.id}/documents/{doc_id}/review/',
            {'status': OnboardingDocument.ReviewStatus.APPROVED, 'review_notes': 'Validado com sucesso.'},
            format='json',
        )
        self.assertEqual(app_res.status_code, 200)
        self.assertEqual(app_res.json()['status'], OnboardingDocument.ReviewStatus.APPROVED)

        ops_patch = admin_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {
                'domain': 'demo-oficial.edu.ao',
                'dns_status': School.SetupStage.APPROVED,
                'google_status': School.SetupStage.SUBMITTED,
                'enable_erp_sync': True,
                'enable_benefits_club': True,
                'enable_online_payments': True,
            },
            format='json',
        )
        self.assertEqual(ops_patch.status_code, 200)
        self.school.refresh_from_db()
        self.assertEqual(self.school.domain, 'demo-oficial.edu.ao')
        self.assertEqual(self.school.dns_status, School.SetupStage.APPROVED)
        self.assertEqual(self.school.google_status, School.SetupStage.SUBMITTED)
        self.assertTrue(self.school.enable_erp_sync)
        self.assertTrue(self.school.enable_benefits_club)
        self.assertTrue(self.school.enable_online_payments)

    def test_csv_importer_and_dns_blueprint_handle_domain_null(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from rest_framework.test import APIClient
        from apps.directory.models import AcademicUser
        from apps.domains.models import DomainConfiguration

        csv_content = (
            'nome_completo;bi_ou_processo;tipo;classe_turma;ano_lectivo\n'
            'Ana Maria Sousa;00998877LA041;ALUNO;10ª A;2026/2027\n'
        ).encode('utf-8')
        upload = SimpleUploadedFile('turma_demo.csv', csv_content, content_type='text/csv')
        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        res = sec_client.post(
            '/api/v1/directory/upload-csv/',
            {'school_id': str(self.school.id), 'file': upload, 'academic_year': '2026/2027'},
            format='multipart',
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['stats']['created_users'], 1)
        student = AcademicUser.objects.get(school=self.school, bi_or_student_id='00998877LA041')
        self.assertFalse(student.institutional_email.endswith('@None'))
        self.assertTrue(student.institutional_email.endswith(f'@{self.school.effective_site_host}'))

        # Domínios sem domain oficial devolvem 400 claro ao gerar blueprint DNS
        config = DomainConfiguration.objects.create(school=self.school)
        admin_client = APIClient()
        admin_client.force_authenticate(user=self.platform_admin)
        bp_res = admin_client.post(f'/api/v1/domains/configs/{config.id}/generate-blueprint/')
        self.assertEqual(bp_res.status_code, 400)

    def test_secretary_cannot_move_records_across_tenants_via_patch(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from apps.accounts.models import UserProfile
        from apps.directory.models import AcademicUser
        from apps.tenants.models import CloudIntegration

        other_school = School.objects.create(
            name='Escola Alvo IDOR',
            nif='5401122334',
            alvara_med_mescti='Alvará 810/2026',
            contact_email='sec@alvo.edulink.ao',
        )
        student = AcademicUser.objects.create(
            school=self.school,
            full_name='Pedro Teste',
            role=AcademicUser.Role.STUDENT,
            institutional_email='pedro.teste@colegio-demo-piloto.edulink.ao',
            bi_or_student_id='00112233LA900',
        )
        ci = CloudIntegration(school=self.school, provider=CloudIntegration.Provider.GOOGLE)
        ci.set_credentials({'sandbox': True})
        ci.save()

        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)

        patch_user = sec_client.patch(
            f'/api/v1/directory/users/{student.id}/',
            {'school': str(other_school.id)},
            format='json',
        )
        self.assertEqual(patch_user.status_code, 403)
        student.refresh_from_db()
        self.assertEqual(student.school_id, self.school.id)

        patch_ci = sec_client.patch(
            f'/api/v1/tenants/integrations/{ci.id}/',
            {'school': str(other_school.id)},
            format='json',
        )
        self.assertEqual(patch_ci.status_code, 403)
        ci.refresh_from_db()
        self.assertEqual(ci.school_id, self.school.id)

        # Secretaria também não pode matricular aluno da escola A noutra escola ou vice-versa
        other_student = AcademicUser.objects.create(
            school=other_school,
            full_name='Outro Aluno',
            role=AcademicUser.Role.STUDENT,
            institutional_email='outro@alvo.edulink.ao',
            bi_or_student_id='00112233LA901',
        )
        enr_res = sec_client.post(
            '/api/v1/directory/enrollments/',
            {
                'user': str(other_student.id),
                'school': str(self.school.id),
                'academic_year': '2026/2027',
                'grade_class': '10ª A',
            },
            format='json',
        )
        self.assertEqual(enr_res.status_code, 400)

    def test_demo_lead_public_create_and_admin_only_listing(self):
        anon = APIClient()
        create_res = anon.post(
            '/api/v1/tenants/demo-leads/',
            {
                'director_name': 'Diretor João Manuel',
                'school_name': 'Colégio Horizonte',
                'phone': '+244 923 444 555',
                'province': 'Luanda',
                'status': 'CONVERTED',  # deve ser ignorado pelo serializer público
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        lead_id = create_res.json()['id']

        # Anónimo e secretaria não podem listar pedidos comerciais
        self.assertEqual(anon.get('/api/v1/tenants/demo-leads/').status_code, 401)
        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        self.assertEqual(sec_client.get('/api/v1/tenants/demo-leads/').status_code, 403)

        admin_client = APIClient()
        admin_client.force_authenticate(user=self.platform_admin)
        list_res = admin_client.get('/api/v1/tenants/demo-leads/')
        self.assertEqual(list_res.status_code, 200)
        results = list_res.json()['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['status'], 'NEW')

        patch_res = admin_client.patch(
            f'/api/v1/tenants/demo-leads/{lead_id}/',
            {'status': 'DEMO_SCHEDULED'},
            format='json',
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()['status'], 'DEMO_SCHEDULED')

    def test_accreditation_readiness_rules_for_demo_med_and_mescti(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from apps.tenants.models import OnboardingDocument

        admin_client = APIClient()
        admin_client.force_authenticate(user=self.platform_admin)

        # 1. Escola demo (domain=None) sem documentos não está pronta para submissão externa
        res_demo = admin_client.get(f'/api/v1/tenants/schools/{self.school.id}/')
        self.assertEqual(res_demo.status_code, 200)
        r_demo = res_demo.json()['accreditation_readiness']
        self.assertTrue(r_demo['is_demo_only'])
        self.assertFalse(r_demo['providers']['google_workspace']['ready'])
        self.assertFalse(r_demo['providers']['canva_education']['ready'])

        # 2. Após atribuir domínio .edu.ao, diretor externo, DNS APPROVED e 4 docs APPROVED -> MED K12 fica pronto
        self.school.domain = 'piloto-med.edu.ao'
        self.school.director_external_email = 'diretor@gmail.com'
        self.school.dns_status = School.SetupStage.APPROVED
        self.school.save()

        with override_settings(PRIVATE_STORAGE_ROOT=self._media_tmp):
            for doc_type in (
                OnboardingDocument.DocumentType.ALVARA_MED_MESCTI,
                OnboardingDocument.DocumentType.NIF_CARD,
                OnboardingDocument.DocumentType.DIRECTOR_BI,
                OnboardingDocument.DocumentType.TECHNICAL_MANDATE,
            ):
                OnboardingDocument.objects.create(
                    school=self.school,
                    doc_type=doc_type,
                    file=SimpleUploadedFile(f'{doc_type.lower()}.pdf', b'%PDF-1.4\n%%EOF'),
                    status=OnboardingDocument.ReviewStatus.APPROVED,
                )

        res_ready = admin_client.get(f'/api/v1/tenants/schools/{self.school.id}/')
        r_ready = res_ready.json()['accreditation_readiness']
        self.assertFalse(r_ready['is_demo_only'])
        self.assertTrue(r_ready['providers']['domain_and_docs']['ready'])
        self.assertTrue(r_ready['providers']['google_workspace']['ready'])
        self.assertTrue(r_ready['providers']['microsoft_365']['ready'])
        self.assertTrue(r_ready['providers']['canva_education']['ready'])
        self.assertTrue(r_ready['providers']['canva_education']['eligible_free'])

        # 3. Instituição MESCTI_HIGHER_ED não é elegível para Canva Educação gratuito
        self.school.institution_type = School.InstitutionType.MESCTI_HIGHER_ED
        self.school.save()
        res_mescti = admin_client.get(f'/api/v1/tenants/schools/{self.school.id}/')
        canva_mescti = res_mescti.json()['accreditation_readiness']['providers']['canva_education']
        self.assertFalse(canva_mescti['eligible_free'])
        self.assertFalse(canva_mescti['ready'])

    def test_school_direct_logo_upload_validation_and_public_delivery(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings

        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        anon_client = APIClient()

        with override_settings(MEDIA_ROOT=self._media_tmp):
            # Rejeita falso PNG / SVG
            bad_res = sec_client.post(
                f'/api/v1/tenants/{self.school.id}/logo/',
                {'logo': SimpleUploadedFile('xss.svg', b'<svg><script>alert(1)</script></svg>')},
                format='multipart',
            )
            self.assertEqual(bad_res.status_code, 400)

            png_bytes = (
                b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01'
                b'\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x00IEND\xaeB`\x82'
            )
            up_res = sec_client.post(
                f'/api/v1/tenants/{self.school.id}/logo/',
                {'logo': SimpleUploadedFile('emblema.png', png_bytes, content_type='image/png')},
                format='multipart',
            )
            self.assertEqual(up_res.status_code, 200)
            logo_url = up_res.json()['logo_url']
            self.assertTrue(logo_url.startswith(f'/api/v1/tenants/{self.school.id}/logo/'))

            get_res = anon_client.get(logo_url)
            self.assertEqual(get_res.status_code, 200)
            self.assertEqual(get_res['X-Content-Type-Options'], 'nosniff')
            self.assertEqual(b''.join(get_res.streaming_content), png_bytes)

    def test_audit_log_captures_ops_actions_and_blocks_non_admins(self):
        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        self.assertEqual(sec_client.get('/api/v1/tenants/audit-logs/').status_code, 403)

        admin_client = APIClient()
        admin_client.force_authenticate(user=self.platform_admin)
        admin_client.post(f'/api/v1/tenants/schools/{self.school.id}/toggle_active/')
        admin_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {'enable_erp_sync': True},
            format='json',
        )

        logs_res = admin_client.get(f'/api/v1/tenants/audit-logs/?school={self.school.id}')
        self.assertEqual(logs_res.status_code, 200)
        actions = [item['action'] for item in logs_res.json()['results']]
        self.assertIn('SCHOOL_STATUS_TOGGLED', actions)
        self.assertIn('SCHOOL_PIPELINE_UPDATED', actions)

    def test_system_health_telemetry_restricted_to_platform_admin(self):
        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        self.assertEqual(sec_client.get('/api/v1/tenants/system-health/').status_code, 403)

        admin_client = APIClient()
        admin_client.force_authenticate(user=self.platform_admin)
        res = admin_client.get('/api/v1/tenants/system-health/')
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['database']['status'], 'ok')
        self.assertTrue(body['private_storage']['writable'])
        self.assertIn('poll-active-school-erps-every-15m', body['celery_beat_tasks'])
        self.assertIn('expire-pending-kwanza-payments-hourly', body['celery_beat_tasks'])
        self.assertIn('remind-expiring-subscriptions-daily', body['celery_beat_tasks'])
        self.assertIn('verify-pending-dns-propagation-hourly', body['celery_beat_tasks'])
        self.assertIn('alert-cloud-integration-errors-hourly', body['celery_beat_tasks'])
        self.assertIn('pending_documents', body['queues'])
        self.assertIn('pending_iban_proofs', body['queues'])

    def test_celery_cloud_integration_error_alert_deduplicates_24h(self):
        from django.core import mail
        from apps.tenants.models import CloudIntegration, PlatformAuditLog
        from apps.tenants.tasks import alert_cloud_integration_errors_task

        ci = CloudIntegration(
            school=self.school,
            provider=CloudIntegration.Provider.GOOGLE,
            sync_enabled=True,
            sync_status=CloudIntegration.SyncStatus.ERROR,
            last_error_message='Quota de utilizadores excedida no Google Workspace.',
        )
        ci.set_credentials({'sandbox': True})
        ci.save()

        mail.outbox.clear()
        first = alert_cloud_integration_errors_task()
        self.assertEqual(first['alerted'], 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('Quota de utilizadores excedida', mail.outbox[0].body)
        self.assertTrue(
            PlatformAuditLog.objects.filter(
                action='CLOUD_INTEGRATION_ERROR_ALERT',
                target_id=str(ci.id),
            ).exists()
        )

        second = alert_cloud_integration_errors_task()
        self.assertEqual(second['alerted'], 0)
        self.assertEqual(second['skipped_recent'], 1)
        self.assertEqual(len(mail.outbox), 1)

    def test_secretary_can_edit_public_site_content_and_exposed_by_domain(self):
        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)

        patch_res = sec_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {
                'about_text': 'Excelência educativa em Luanda.',
                'phone': '+244 923 555 000',
                'is_active': False,  # deve permanecer ignorado pela regra multi-tenant
                'public_notices': [
                    {
                        'title': 'Reunião de Encarregados',
                        'body': 'Sábado às 09h00 no anfiteatro.',
                        'published_at': '2026-03-14',
                        'category': 'EVENTO',
                    }
                ],
                'enrollment_calendar': [
                    {
                        'phase': 'Confirmação de Matrículas',
                        'period': '15/01 a 10/02',
                        'audience': 'Alunos internos',
                        'notes': 'Trazer BI atualizado.',
                    }
                ],
                'academic_programs': [
                    {
                        'name': 'Ciências Físicas e Biológicas',
                        'level': '10ª à 12ª Classe',
                        'shift': 'Manhã / Tarde',
                        'description': 'Preparação pré-universitária em saúde e engenharia.',
                    }
                ],
            },
            format='json',
        )
        self.assertEqual(patch_res.status_code, 200)
        self.school.refresh_from_db()
        self.assertTrue(self.school.is_active)
        self.assertEqual(len(self.school.public_notices), 1)
        self.assertEqual(self.school.enrollment_calendar[0]['phase'], 'Confirmação de Matrículas')
        self.assertEqual(self.school.academic_programs[0]['name'], 'Ciências Físicas e Biológicas')

        bad_res = sec_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {'public_notices': [{'body': 'Sem título'}]},
            format='json',
        )
        self.assertEqual(bad_res.status_code, 400)

        anon = APIClient()
        pub_res = anon.get(f'/api/v1/tenants/by-domain/?domain={self.school.effective_site_host}')
        self.assertEqual(pub_res.status_code, 200)
        pub_data = pub_res.json()
        self.assertEqual(pub_data['public_notices'][0]['title'], 'Reunião de Encarregados')
        self.assertEqual(pub_data['enrollment_calendar'][0]['period'], '15/01 a 10/02')
        self.assertEqual(pub_data['academic_programs'][0]['level'], '10ª à 12ª Classe')

    def test_school_effective_logo_url_resolves_when_logo_url_blank_and_propagates_to_auth_me(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        png_bytes = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' + b'\x00' * 16
        up_res = sec_client.post(
            f'/api/v1/tenants/{self.school.id}/logo/',
            {'logo': SimpleUploadedFile('emblema.png', png_bytes, content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(up_res.status_code, 200)

        School.objects.filter(id=self.school.id).update(logo_url='')
        self.school.refresh_from_db()
        expected_prefix = f'/api/v1/tenants/{self.school.id}/logo/'
        self.assertIsNotNone(self.school.effective_logo_url)
        self.assertTrue(self.school.effective_logo_url.startswith(expected_prefix))

        me_res = sec_client.get('/api/v1/auth/me/')
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()['school_logo_url'], self.school.effective_logo_url)

        self.assertEqual(sec_client.delete(f'/api/v1/tenants/{self.school.id}/logo/').status_code, 200)

    def test_onboarding_document_rejects_spoofed_magic_bytes_and_storage_factory_supports_s3(self):
        from django.core.exceptions import ImproperlyConfigured
        from django.core.files.storage import FileSystemStorage
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from apps.core.storage import build_private_document_storage
        from apps.tenants.models import OnboardingDocument

        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)

        with override_settings(PRIVATE_STORAGE_ROOT=self._media_tmp, MEDIA_ROOT=self._media_tmp):
            fake_pdf = SimpleUploadedFile('alvara.pdf', b'<script>alert(1)</script>', content_type='application/pdf')
            bad_res = sec_client.post(
                f'/api/v1/tenants/{self.school.id}/documents/',
                {'doc_type': OnboardingDocument.DocumentType.ALVARA_MED_MESCTI, 'file': fake_pdf},
                format='multipart',
            )
            self.assertEqual(bad_res.status_code, 400)
            self.assertIsInstance(build_private_document_storage(), FileSystemStorage)

        with override_settings(
            PRIVATE_STORAGE_BACKEND='s3',
            PRIVATE_S3_BUCKET_NAME='',
            PRIVATE_S3_ACCESS_KEY_ID='',
            PRIVATE_S3_SECRET_ACCESS_KEY='',
        ):
            with self.assertRaises(ImproperlyConfigured):
                build_private_document_storage()

    def test_secretary_cannot_create_school_via_viewset_or_escalate_flags_or_inject_logo_url(self):
        unlinked_user = get_user_model().objects.create_user(username='sec_unlinked', password='Password123!')
        UserProfile.objects.create(user=unlinked_user, role=UserProfile.Role.SCHOOL_SECRETARY, school=None)
        unlinked_client = APIClient()
        unlinked_client.force_authenticate(user=unlinked_user)

        create_res = unlinked_client.post(
            '/api/v1/tenants/schools/',
            {
                'name': 'Escola Escalada',
                'nif': '5408887771',
                'alvara_med_mescti': 'ALV-ESC-1',
                'contact_email': 'dir@escalada.ao',
                'enable_erp_sync': True,
                'enable_benefits_club': True,
                'enable_online_payments': True,
                'apd_notified': True,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 403)

        sec_client = APIClient()
        sec_client.force_authenticate(user=self.secretary)
        xss_logo = sec_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {'logo_url': 'javascript:alert(1)'},
            format='json',
        )
        self.assertEqual(xss_logo.status_code, 400)

        esc_patch = sec_client.patch(
            f'/api/v1/tenants/schools/{self.school.id}/',
            {
                'apd_notified': True,
                'apd_dossier_number': 'FAKE-APD',
                'enable_erp_sync': True,
                'enable_benefits_club': True,
                'enable_online_payments': True,
            },
            format='json',
        )
        self.assertEqual(esc_patch.status_code, 200)
        self.school.refresh_from_db()
        self.assertFalse(self.school.apd_notified)
        self.assertFalse(self.school.enable_erp_sync)
        self.assertFalse(self.school.enable_benefits_club)
        self.assertFalse(self.school.enable_online_payments)


