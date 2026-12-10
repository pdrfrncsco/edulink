import os
import sys
from datetime import timedelta
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured
import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent

_DEV_SECRET_KEY = 'edulink-dev-insecure-secret-key-angola-2026'
_DEV_FERNET_KEY = 'dGhpcy1pcy1hLTMyLWJ5dGUtc2VjcmV0LWtleS1mb3ItZGV2IQ=='
_DEV_JWT_SECRET = 'edulink-passport-jwt-secret-signature-2026'
_DEV_KWANZA_SECRET = 'edulink-kwanza-dev-secret'
_DEV_KEYCLOAK_ADMIN_PASSWORD = 'edulink_kc_admin_2026'
_DEV_DB_URL = 'postgres://edulink_admin:dev_password_123@127.0.0.1:5432/edulink'

SECRET_KEY = os.getenv('SECRET_KEY', _DEV_SECRET_KEY)

_IS_LOCAL_SETTINGS = os.getenv('DJANGO_SETTINGS_MODULE', '').endswith('settings_local')
DEBUG = os.getenv('DEBUG', 'True' if _IS_LOCAL_SETTINGS else 'False').lower() in ('true', '1', 'yes')

_DEFAULT_ALLOWED_HOSTS = '*' if DEBUG else 'localhost,127.0.0.1,backend,edulink.ao,.edulink.ao,.edu.ao'
ALLOWED_HOSTS = [host.strip() for host in os.getenv('ALLOWED_HOSTS', _DEFAULT_ALLOWED_HOSTS).split(',') if host.strip()]

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third party apps
    'rest_framework',
    'corsheaders',
    'django_filters',

    # EduLink Core & Tenant Apps
    'apps.core',
    'apps.tenants',
    'apps.directory',
    'apps.provisioning',
    'apps.passport',
    'apps.domains',
    'apps.compliance',
    'apps.accounts',
    'apps.erp_sync',
    'apps.benefits',
    'apps.billing',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'] if (BASE_DIR / 'templates').is_dir() else [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

# Database
# Default to PostgreSQL, with fallback for standalone tests
_DATABASE_URL_RAW = os.getenv('DATABASE_URL', _DEV_DB_URL)
DATABASES = {
    'default': dj_database_url.config(
        default=_DATABASE_URL_RAW,
        conn_max_age=600,
        conn_health_checks=True,
    )
}

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'pt-pt'
TIME_ZONE = 'Africa/Luanda'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'
PRIVATE_STORAGE_ROOT = Path(os.getenv('PRIVATE_STORAGE_ROOT', str(BASE_DIR / 'private_storage')))
PRIVATE_STORAGE_BACKEND = os.getenv('PRIVATE_STORAGE_BACKEND', 'filesystem').strip().lower()
PRIVATE_S3_BUCKET_NAME = os.getenv('PRIVATE_S3_BUCKET_NAME', '').strip()
PRIVATE_S3_ENDPOINT_URL = os.getenv('PRIVATE_S3_ENDPOINT_URL', '').strip()
PRIVATE_S3_REGION_NAME = os.getenv('PRIVATE_S3_REGION_NAME', 'auto').strip()
PRIVATE_S3_ACCESS_KEY_ID = os.getenv('PRIVATE_S3_ACCESS_KEY_ID', '').strip()
PRIVATE_S3_SECRET_ACCESS_KEY = os.getenv('PRIVATE_S3_SECRET_ACCESS_KEY', '').strip()

STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage'
        if not DEBUG
        else 'django.contrib.staticfiles.storage.StaticFilesStorage',
    },
}

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# REST Framework
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': os.getenv('DRF_THROTTLE_ANON', '180/min'),
        'user': os.getenv('DRF_THROTTLE_USER', '600/min'),
        'auth_sensitive': os.getenv('DRF_THROTTLE_AUTH', '20/min'),
        'public_lead': os.getenv('DRF_THROTTLE_LEAD', '10/hour'),
        'passport_verify': os.getenv('DRF_THROTTLE_VERIFY', '60/min'),
        'partner_pos': os.getenv('DRF_THROTTLE_POS', '60/min'),
        'consent_public': os.getenv('DRF_THROTTLE_CONSENT', '30/min'),
    },
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 50,
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    'DEFAULT_RENDERER_CLASSES': (
        ['rest_framework.renderers.JSONRenderer', 'rest_framework.renderers.BrowsableAPIRenderer']
        if DEBUG
        else ['rest_framework.renderers.JSONRenderer']
    ),
}
if os.getenv('DRF_NUM_PROXIES', '').strip().isdigit():
    REST_FRAMEWORK['NUM_PROXIES'] = int(os.getenv('DRF_NUM_PROXIES').strip())

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=4),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=14),
    'ROTATE_REFRESH_TOKENS': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# CORS
from corsheaders.defaults import default_headers

CORS_ALLOW_ALL_ORIGINS = DEBUG
CORS_ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if origin.strip()
]
CORS_ALLOWED_ORIGIN_REGEXES = (
    []
    if DEBUG
    else [
        r'^https://([a-z0-9-]+\.)?edulink\.ao$',
        r'^https://([a-z0-9-]+\.)+edu\.ao$',
    ]
)
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = (
    *default_headers,
    'x-partner-api-key',
)

# Celery Configuration
CELERY_BROKER_URL = os.getenv('CELERY_BROKER_URL', 'redis://redis:6379/0')
CELERY_RESULT_BACKEND = os.getenv('CELERY_RESULT_BACKEND', 'redis://redis:6379/0')

# Cache partilhada (Redis em runtime multi-worker; LocMem em testes/collectstatic)
REDIS_CACHE_URL = os.getenv('REDIS_CACHE_URL', CELERY_BROKER_URL)
if 'test' in sys.argv:
    CELERY_TASK_ALWAYS_EAGER = True
    CELERY_TASK_EAGER_PROPAGATES = True

if not any(cmd in sys.argv for cmd in ('collectstatic', 'test')) and REDIS_CACHE_URL.startswith(('redis://', 'rediss://')):
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': REDIS_CACHE_URL,
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'edulink-default-cache',
        }
    }
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = TIME_ZONE
CELERY_BEAT_SCHEDULE = {
    'poll-active-school-erps-every-15m': {
        'task': 'apps.erp_sync.tasks.poll_all_active_erps_task',
        'schedule': timedelta(minutes=15),
    },
    'expire-pending-kwanza-payments-hourly': {
        'task': 'apps.billing.tasks.expire_pending_kwanza_payments_task',
        'schedule': timedelta(hours=1),
    },
    'remind-expiring-subscriptions-daily': {
        'task': 'apps.billing.tasks.send_subscription_renewal_reminders_task',
        'schedule': timedelta(hours=24),
    },
    'verify-pending-dns-propagation-hourly': {
        'task': 'apps.domains.tasks.verify_pending_dns_propagations_task',
        'schedule': timedelta(hours=1),
    },
    'alert-cloud-integration-errors-hourly': {
        'task': 'apps.tenants.tasks.alert_cloud_integration_errors_task',
        'schedule': timedelta(hours=1),
    },
}

# EduLink Security & Crypto
# Chave Fernet (AES-256) para encriptação de segredos e credenciais de nuvem
EDULINK_FERNET_KEY = os.getenv('EDULINK_FERNET_KEY', _DEV_FERNET_KEY)
EDULINK_JWT_SECRET = os.getenv('EDULINK_JWT_SECRET', _DEV_JWT_SECRET)
EDULINK_PUBLIC_BASE_URL = os.getenv('EDULINK_PUBLIC_BASE_URL', 'http://localhost:3000')

# Billing & Kwanzas (Multicaixa Express / KWiK / Faturação AGT)
KWANZA_GATEWAY_WEBHOOK_SECRET = os.getenv('KWANZA_GATEWAY_WEBHOOK_SECRET', _DEV_KWANZA_SECRET)
KWANZA_SANDBOX_ENABLED = os.getenv(
    'KWANZA_SANDBOX_ENABLED',
    'True' if DEBUG else 'False',
).lower() in ('true', '1', 'yes')
EDULINK_ISSUER_NAME = os.getenv('EDULINK_ISSUER_NAME', 'EduLink Tecnologia Educacional, Lda.')
EDULINK_ISSUER_NIF = os.getenv('EDULINK_ISSUER_NIF', '5417098123')
EDULINK_AGT_SOFTWARE_CERT = os.getenv('EDULINK_AGT_SOFTWARE_CERT', 'AGT-CERT-EDULINK-2026')
EDULINK_AGT_SERIES = os.getenv('EDULINK_AGT_SERIES', '')
EDULINK_ISSUER_CITY = os.getenv('EDULINK_ISSUER_CITY', 'Luanda')
EDULINK_ISSUER_ADDRESS = os.getenv('EDULINK_ISSUER_ADDRESS', 'Talatona, Luanda')

# Keycloak SSO (OIDC / SAML 2.0 para Canva para Educação)
KEYCLOAK_INTERNAL_URL = os.getenv('KEYCLOAK_INTERNAL_URL', 'http://keycloak:8080')
KEYCLOAK_PUBLIC_URL = os.getenv('KEYCLOAK_PUBLIC_URL', 'http://localhost:8080')
KEYCLOAK_REALM = os.getenv('KEYCLOAK_REALM', 'edulink')
KEYCLOAK_ADMIN_USER = os.getenv('KEYCLOAK_ADMIN_USER', 'admin')
# Vazio fora do Docker ativa modo Sandbox local sem timeouts de rede; obrigatório em produção.
KEYCLOAK_ADMIN_PASSWORD = os.getenv('KEYCLOAK_ADMIN_PASSWORD', '')

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = os.getenv('SESSION_COOKIE_SECURE', 'True').lower() in ('true', '1', 'yes')
    CSRF_COOKIE_SECURE = os.getenv('CSRF_COOKIE_SECURE', 'True').lower() in ('true', '1', 'yes')

    _skip_secret_guard = any(cmd in sys.argv for cmd in ('collectstatic', 'test'))
    if not _skip_secret_guard:
        _insecure_vars = []
        if not SECRET_KEY or SECRET_KEY in (_DEV_SECRET_KEY, 'edulink-insecure-dev-key-change-in-production-2026-ao'):
            _insecure_vars.append('SECRET_KEY')
        if not ALLOWED_HOSTS or '*' in ALLOWED_HOSTS:
            _insecure_vars.append('ALLOWED_HOSTS')
        if 'dev_password_123' in _DATABASE_URL_RAW:
            _insecure_vars.append('DATABASE_URL')
        if not EDULINK_FERNET_KEY or EDULINK_FERNET_KEY == _DEV_FERNET_KEY:
            _insecure_vars.append('EDULINK_FERNET_KEY')
        if not EDULINK_JWT_SECRET or EDULINK_JWT_SECRET == _DEV_JWT_SECRET:
            _insecure_vars.append('EDULINK_JWT_SECRET')
        if not KWANZA_GATEWAY_WEBHOOK_SECRET or KWANZA_GATEWAY_WEBHOOK_SECRET == _DEV_KWANZA_SECRET:
            _insecure_vars.append('KWANZA_GATEWAY_WEBHOOK_SECRET')
        if KEYCLOAK_ADMIN_PASSWORD == _DEV_KEYCLOAK_ADMIN_PASSWORD:
            _insecure_vars.append('KEYCLOAK_ADMIN_PASSWORD')
        if _insecure_vars:
            raise ImproperlyConfigured(
                f"Variáveis de segurança obrigatórias em produção (DEBUG=False) com valores padrão ou vazios: {', '.join(_insecure_vars)}"
            )

# Cloudflare & DNS.AO Automation
CLOUDFLARE_API_TOKEN = os.getenv('CLOUDFLARE_API_TOKEN', '')
CLOUDFLARE_ACCOUNT_ID = os.getenv('CLOUDFLARE_ACCOUNT_ID', '')
EDULINK_WEB_TARGET = os.getenv('EDULINK_WEB_TARGET', 'sites.edulink.ao')

# Caddy On-Demand TLS (Domínios base da plataforma)
EDULINK_PLATFORM_DOMAINS = [
    d.strip().lower()
    for d in os.getenv(
        'EDULINK_PLATFORM_DOMAINS',
        'edulink.ao,www.edulink.ao,admin.edulink.ao,ops.edulink.ao,portal.edulink.ao,sso.edulink.ao,auth.edulink.ao,api.edulink.ao'
    ).split(',')
    if d.strip()
]

_DEFAULT_CSRF_ORIGINS = [
    *CORS_ALLOWED_ORIGINS,
    *[f'https://{d}' for d in EDULINK_PLATFORM_DOMAINS],
    'https://*.edulink.ao',
    'https://*.edu.ao',
]
if DEBUG:
    _DEFAULT_CSRF_ORIGINS.extend([
        'http://localhost',
        'http://localhost:3000',
        'http://127.0.0.1',
        'http://127.0.0.1:3000',
        'http://*.localhost',
        'http://*.localhost:3000',
        'https://*.trycloudflare.com',
        'https://*.ngrok-free.app',
        'https://*.ngrok-free.dev',
        'https://*.ngrok.io',
        'https://*.loca.lt',
    ])

_env_csrf_origins = [
    origin.strip() for origin in os.getenv('CSRF_TRUSTED_ORIGINS', '').split(',') if origin.strip()
]
CSRF_TRUSTED_ORIGINS = list(dict.fromkeys(_env_csrf_origins or _DEFAULT_CSRF_ORIGINS))

# Transactional Email (SMTP em Produção / Console em Dev sem EMAIL_HOST)
EMAIL_HOST = os.getenv('EMAIL_HOST', '')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True').lower() in ('true', '1', 'yes')
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', 'EduLink Angola <no-reply@edulink.ao>')
if os.getenv('EMAIL_BACKEND'):
    EMAIL_BACKEND = os.getenv('EMAIL_BACKEND')
elif EMAIL_HOST:
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
else:
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
