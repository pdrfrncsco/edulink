import uuid
from django.conf import settings
from django.db import models


class PlatformAuditLog(models.Model):
    """Trilho imutável de auditoria para operações sensíveis executadas no Backoffice /ops."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='edulink_audit_logs',
        verbose_name='Operador',
    )
    actor_email = models.CharField(max_length=255, blank=True, verbose_name='Identificador do Operador')
    school = models.ForeignKey(
        'tenants.School',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='audit_logs',
        verbose_name='Escola Afetada',
    )
    school_name = models.CharField(max_length=255, blank=True, verbose_name='Nome da Escola')
    action = models.CharField(max_length=64, db_index=True, verbose_name='Ação')
    target_type = models.CharField(max_length=64, verbose_name='Entidade')
    target_id = models.CharField(max_length=64, blank=True, verbose_name='ID Alvo')
    summary = models.CharField(max_length=500, verbose_name='Resumo')
    metadata = models.JSONField(default=dict, blank=True, verbose_name='Metadados')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = 'Registo de Auditoria'
        verbose_name_plural = 'Registos de Auditoria'
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.action}] {self.summary}"
