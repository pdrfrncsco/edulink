from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AcademicUserViewSet,
    EnrollmentViewSet,
    CSVImportAPIView,
    DirectorySampleXLSXAPIView,
)

app_name = 'directory'

router = DefaultRouter()
router.register(r'users', AcademicUserViewSet, basename='academic-user')
router.register(r'enrollments', EnrollmentViewSet, basename='enrollment')

urlpatterns = [
    path('upload-csv/', CSVImportAPIView.as_view(), name='upload-csv'),
    path('sample-xlsx/', DirectorySampleXLSXAPIView.as_view(), name='sample-xlsx'),
    path('', include(router.urls)),
]
