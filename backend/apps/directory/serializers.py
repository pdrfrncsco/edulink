from django.db import transaction
from rest_framework import serializers
from .models import AcademicUser, Enrollment
from .services.csv_importer import generate_institutional_email


class EnrollmentSerializer(serializers.ModelSerializer):
    school_name = serializers.ReadOnlyField(source='school.name')
    user_name = serializers.ReadOnlyField(source='user.full_name')
    institutional_email = serializers.ReadOnlyField(source='user.institutional_email')

    class Meta:
        model = Enrollment
        fields = [
            'id',
            'user',
            'user_name',
            'institutional_email',
            'school',
            'school_name',
            'academic_year',
            'grade_class',
            'status',
            'created_at',
            'updated_at',
        ]

    def validate(self, attrs):
        user = attrs.get('user') or (self.instance.user if self.instance else None)
        school = attrs.get('school') or (self.instance.school if self.instance else None)
        if user and school and str(user.school_id) != str(school.id):
            raise serializers.ValidationError({
                'user': 'O utilizador académico selecionado pertence a outra instituição de ensino.'
            })
        return attrs


class AcademicUserSerializer(serializers.ModelSerializer):
    school_name = serializers.ReadOnlyField(source='school.name')
    active_enrollment = serializers.SerializerMethodField()
    grade_class = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=50)
    academic_year = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=20)

    class Meta:
        model = AcademicUser
        fields = [
            'id',
            'school',
            'school_name',
            'full_name',
            'role',
            'institutional_email',
            'bi_or_student_id',
            'phone',
            'personal_email',
            'external_google_id',
            'external_ms_id',
            'is_active',
            'active_enrollment',
            'grade_class',
            'academic_year',
            'created_at',
        ]
        read_only_fields = ['institutional_email', 'external_google_id', 'external_ms_id']

    @transaction.atomic
    def create(self, validated_data):
        grade_class = (validated_data.pop('grade_class', '') or '').strip()
        academic_year = (validated_data.pop('academic_year', '') or '').strip() or '2026/2027'
        school = validated_data['school']
        email_domain = school.domain or school.effective_site_host
        validated_data['institutional_email'] = generate_institutional_email(
            validated_data['full_name'],
            email_domain,
            school,
        )
        academic_user = super().create(validated_data)
        if grade_class:
            Enrollment.objects.create(
                user=academic_user,
                school=school,
                academic_year=academic_year,
                grade_class=grade_class,
                status=Enrollment.Status.ACTIVE,
            )
        return academic_user

    def get_active_enrollment(self, obj):
        latest = obj.enrollments.order_by('-created_at').first()
        if latest:
            return {
                'id': str(latest.id),
                'academic_year': latest.academic_year,
                'grade_class': latest.grade_class,
                'status': latest.status,
            }
        return None


class CSVImportUploadSerializer(serializers.Serializer):
    school_id = serializers.UUIDField(help_text="UUID da instituição escolar")
    file = serializers.FileField(help_text="Ficheiro CSV com colunas: nome, bi, papel, turma, ano_lectivo")
    academic_year = serializers.CharField(
        max_length=20,
        required=False,
        default="2026/2027",
        help_text="Ano lectivo de referência (padrão: 2026/2027)"
    )
