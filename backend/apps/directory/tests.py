from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.directory.models import AcademicUser
from apps.tenants.models import School


class DirectoryCSVImporterTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name='Colégio Luanda Sul',
            nif='5488887777',
            alvara_med_mescti='Alvará 999',
            domain='luandasul.edu.ao',
            contact_email='sec@luandasul.edu.ao',
        )
        sec = get_user_model().objects.create_user(username='sec_dir', password='Password123!')
        UserProfile.objects.create(user=sec, role=UserProfile.Role.SCHOOL_SECRETARY, school=self.school)
        self.client = APIClient()
        self.client.force_authenticate(user=sec)

    def test_csv_import_handles_accents_particles_and_email_collisions(self):
        csv_content = (
            "nome_completo;bi_ou_processo;tipo;classe_turma;ano_lectivo\n"
            "João Conceição da Silva;001LA01;ALUNO;10ª A;2026/2027\n"
            "João da Silva;002LA02;ALUNO;10ª B;2026/2027\n"
            "António Mukinda;003LA03;PROFESSOR;Física;2026/2027\n"
        ).encode('utf-8')
        upload = SimpleUploadedFile('turma.csv', csv_content, content_type='text/csv')

        res = self.client.post(
            '/api/v1/directory/upload-csv/',
            {'school_id': str(self.school.id), 'file': upload, 'academic_year': '2026/2027'},
            format='multipart',
        )
        self.assertEqual(res.status_code, 200)
        stats = res.json()['stats']
        self.assertEqual(stats['created_users'], 3)
        self.assertEqual(stats['created_enrollments'], 3)

        emails = list(
            AcademicUser.objects.filter(school=self.school)
            .order_by('created_at')
            .values_list('institutional_email', flat=True)
        )
        self.assertEqual(emails, [
            'joao.silva@luandasul.edu.ao',
            'joao.silva2@luandasul.edu.ao',
            'antonio.mukinda@luandasul.edu.ao',
        ])

    def test_send_activation_email_and_bulk_invites(self):
        student = AcademicUser.objects.create(
            school=self.school,
            full_name='Mariana Kiala',
            role=AcademicUser.Role.STUDENT,
            institutional_email='mariana.kiala@luandasul.edu.ao',
            personal_email='mariana.pessoal@gmail.com',
            bi_or_student_id='00778811LA099',
        )
        mail.outbox.clear()

        single_res = self.client.post(f'/api/v1/directory/users/{student.id}/send-activation-email/')
        self.assertEqual(single_res.status_code, 200)
        self.assertEqual(single_res.json()['recipient'], 'mariana.pessoal@gmail.com')
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('00778811LA099', mail.outbox[0].body)
        self.assertIn('/portal', mail.outbox[0].body)

        bulk_res = self.client.post(
            '/api/v1/directory/users/send-bulk-activation-emails/',
            {'school_id': str(self.school.id)},
            format='json',
        )
        self.assertEqual(bulk_res.status_code, 200)
        self.assertEqual(bulk_res.json()['sent'], 1)
        self.assertEqual(len(mail.outbox), 2)

    def test_single_user_creation_and_demo_to_official_domain_migration(self):
        demo_school = School.objects.create(
            name='Colégio Futuro Demo',
            nif='5488889999',
            alvara_med_mescti='Alvará 998',
            domain=None,
            preview_slug='futuro-demo',
            contact_email='sec@futuro-demo.edulink.ao',
        )
        sec_demo = get_user_model().objects.create_user(username='sec_futuro', password='Password123!')
        UserProfile.objects.create(user=sec_demo, role=UserProfile.Role.SCHOOL_SECRETARY, school=demo_school)
        demo_client = APIClient()
        demo_client.force_authenticate(user=sec_demo)

        # Criação unitária gera automaticamente o e-mail institucional
        create_res = demo_client.post(
            '/api/v1/directory/users/',
            {
                'school': str(demo_school.id),
                'full_name': 'Helena Sofia Mateus',
                'role': AcademicUser.Role.STUDENT,
                'bi_or_student_id': '00991122LA077',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        self.assertEqual(create_res.json()['institutional_email'], 'helena.mateus@futuro-demo.edulink.ao')

        # Ativar conta antes da migração
        act_res = APIClient().post(
            '/api/v1/auth/activate-academic/',
            {
                'institutional_email': 'helena.mateus@futuro-demo.edulink.ao',
                'bi_or_student_id': '00991122LA077',
                'password': 'StudentPass2026!',
            },
            format='json',
        )
        self.assertEqual(act_res.status_code, 201)

        # Após atribuição do domínio oficial, migrar endereços para .edu.ao
        demo_school.domain = 'futuro.edu.ao'
        demo_school.save(update_fields=['domain'])
        mig_res = demo_client.post(
            '/api/v1/directory/users/migrate-domain/',
            {'school_id': str(demo_school.id)},
            format='json',
        )
        self.assertEqual(mig_res.status_code, 200)
        self.assertEqual(mig_res.json()['migrated_count'], 1)
        student = AcademicUser.objects.get(school=demo_school, bi_or_student_id='00991122LA077')
        self.assertEqual(student.institutional_email, 'helena.mateus@futuro.edu.ao')
        self.assertEqual(student.account_profile.user.email, 'helena.mateus@futuro.edu.ao')

    def test_xlsx_upload_dry_run_import_and_sample_download_and_atomic_enrollment(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        # Download do modelo Excel oficial
        dl_res = self.client.get('/api/v1/directory/sample-xlsx/')
        self.assertEqual(dl_res.status_code, 200)
        self.assertIn('openxmlformats', dl_res['Content-Type'])
        self.assertEqual(dl_res.content[:4], b'PK\x03\x04')

        # Dry-run de ficheiro Excel não persiste utilizadores
        xlsx_file = SimpleUploadedFile(
            'pauta_10a.xlsx',
            dl_res.content,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        preview_res = self.client.post(
            '/api/v1/directory/upload-csv/?dry_run=true',
            {'school_id': str(self.school.id), 'file': xlsx_file, 'academic_year': '2026/2027'},
            format='multipart',
        )
        self.assertEqual(preview_res.status_code, 200)
        preview_body = preview_res.json()
        self.assertTrue(preview_body['dry_run'])
        self.assertEqual(preview_body['stats']['total_rows'], 3)
        self.assertFalse(AcademicUser.objects.filter(bi_or_student_id='004411223LA045').exists())

        # Upload real de .xlsx cria estudantes/docentes + matrículas
        xlsx_file.seek(0)
        import_res = self.client.post(
            '/api/v1/directory/upload-csv/',
            {'school_id': str(self.school.id), 'file': xlsx_file, 'academic_year': '2026/2027'},
            format='multipart',
        )
        self.assertEqual(import_res.status_code, 200)
        self.assertEqual(import_res.json()['stats']['created_users'], 3)
        self.assertEqual(
            AcademicUser.objects.get(bi_or_student_id='004411223LA045').institutional_email,
            'ana.manuel@luandasul.edu.ao',
        )

        # Criação unitária com matrícula atómica (grade_class)
        atomic_res = self.client.post(
            '/api/v1/directory/users/',
            {
                'school': str(self.school.id),
                'full_name': 'Tiago Bento Ngola',
                'role': 'STUDENT',
                'bi_or_student_id': '00991188LA011',
                'grade_class': '11ª B',
                'academic_year': '2026/2027',
            },
            format='json',
        )
        self.assertEqual(atomic_res.status_code, 201)
        body = atomic_res.json()
        self.assertEqual(body['institutional_email'], 'tiago.ngola@luandasul.edu.ao')
        self.assertIsNotNone(body['active_enrollment'])
        self.assertEqual(body['active_enrollment']['grade_class'], '11ª B')

    def test_promote_academic_year_promotes_and_graduates_safely(self):
        from apps.directory.models import Enrollment

        s1 = AcademicUser.objects.create(
            school=self.school,
            full_name='Alice Muxima',
            role=AcademicUser.Role.STUDENT,
            institutional_email='alice.muxima@luandasul.edu.ao',
            bi_or_student_id='00112200LA01',
        )
        s2 = AcademicUser.objects.create(
            school=self.school,
            full_name='Beto Kiala',
            role=AcademicUser.Role.STUDENT,
            institutional_email='beto.kiala@luandasul.edu.ao',
            bi_or_student_id='00112200LA02',
        )
        Enrollment.objects.create(
            user=s1, school=self.school, academic_year='2026/2027', grade_class='10ª A', status=Enrollment.Status.ACTIVE
        )
        enr_final = Enrollment.objects.create(
            user=s2, school=self.school, academic_year='2026/2027', grade_class='12ª A', status=Enrollment.Status.ACTIVE
        )

        res = self.client.post(
            '/api/v1/directory/enrollments/promote-year/',
            {
                'school_id': str(self.school.id),
                'source_academic_year': '2026/2027',
                'target_academic_year': '2027/2028',
                'grade_class_map': {'10ª A': '11ª A'},
                'graduating_classes': ['12ª A'],
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        summary = res.json()
        self.assertEqual(summary['promoted_count'], 1)
        self.assertEqual(summary['graduated_count'], 1)

        next_enr = Enrollment.objects.get(user=s1, academic_year='2027/2028')
        self.assertEqual(next_enr.grade_class, '11ª A')
        self.assertEqual(next_enr.status, Enrollment.Status.ACTIVE)

        enr_final.refresh_from_db()
        self.assertEqual(enr_final.status, Enrollment.Status.GRADUATED)
