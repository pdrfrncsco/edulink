from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    CloudIntegrationViewSet,
    DemoLeadViewSet,
    PlatformAuditLogViewSet,
    SchoolLogoView,
    SchoolOnboardAPIView,
    SchoolOnboardingDocumentDownloadView,
    SchoolOnboardingDocumentListCreateView,
    SchoolOnboardingDocumentReviewView,
    SchoolPublicDetailView,
    SchoolViewSet,
    SystemHealthAPIView,
    TLSDomainCheckAPIView,
)

app_name = 'tenants'

router = DefaultRouter()
router.register(r'schools', SchoolViewSet, basename='school')
router.register(r'integrations', CloudIntegrationViewSet, basename='cloud-integration')
router.register(r'demo-leads', DemoLeadViewSet, basename='demo-lead')
router.register(r'audit-logs', PlatformAuditLogViewSet, basename='audit-log')

urlpatterns = [
    path('by-domain/', SchoolPublicDetailView.as_view(), name='school-by-domain'),
    path('tls-check/', TLSDomainCheckAPIView.as_view(), name='tls-check'),
    path('system-health/', SystemHealthAPIView.as_view(), name='system-health'),
    path('onboard/', SchoolOnboardAPIView.as_view(), name='school-onboard'),
    path('<uuid:school_id>/logo/', SchoolLogoView.as_view(), name='school-logo'),
    path('<uuid:school_id>/logo', SchoolLogoView.as_view(), name='school-logo-noslash'),
    path(
        '<uuid:school_id>/documents/',
        SchoolOnboardingDocumentListCreateView.as_view(),
        name='school-documents',
    ),
    path(
        '<uuid:school_id>/documents/<uuid:doc_id>/download/',
        SchoolOnboardingDocumentDownloadView.as_view(),
        name='school-document-download',
    ),
    path(
        '<uuid:school_id>/documents/<uuid:doc_id>/review/',
        SchoolOnboardingDocumentReviewView.as_view(),
        name='school-document-review',
    ),
    path('', include(router.urls)),
]
