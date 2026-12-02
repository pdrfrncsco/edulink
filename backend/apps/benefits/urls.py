from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    BenefitCatalogAPIView,
    BenefitOfferViewSet,
    BenefitPartnerLogoView,
    BenefitPartnerViewSet,
    BenefitRedeemAPIView,
    BenefitRedemptionViewSet,
    PartnerPOSPortalAPIView,
    PartnerPOSVoucherVerifyAPIView,
    PublicBenefitsShowcaseAPIView,
)

app_name = 'benefits'

router = DefaultRouter()
router.register(r'partners', BenefitPartnerViewSet, basename='benefit-partner')
router.register(r'offers', BenefitOfferViewSet, basename='benefit-offer')
router.register(r'redemptions', BenefitRedemptionViewSet, basename='benefit-redemption')

urlpatterns = [
    path('public-showcase/', PublicBenefitsShowcaseAPIView.as_view(), name='public-showcase'),
    path('public-showcase', PublicBenefitsShowcaseAPIView.as_view(), name='public-showcase-noslash'),
    path('partners/<uuid:partner_id>/logo/', BenefitPartnerLogoView.as_view(), name='partner-logo'),
    path('partners/<uuid:partner_id>/logo', BenefitPartnerLogoView.as_view(), name='partner-logo-noslash'),
    path('catalog/', BenefitCatalogAPIView.as_view(), name='benefit-catalog'),
    path('redeem/', BenefitRedeemAPIView.as_view(), name='benefit-redeem'),
    path('pos/partner/', PartnerPOSPortalAPIView.as_view(), name='pos-partner'),
    path('pos/validate-voucher/', PartnerPOSVoucherVerifyAPIView.as_view(), name='pos-validate-voucher'),
    path('', include(router.urls)),
]
