import uuid
from django.db import models


class DemoLead(models.Model):
    """
    Pedidos de demonstração comercial capturados na Landing Page (edulink.ao)
    antes do encaminhamento para WhatsApp/equipa comercial.
    """

    class Status(models.TextChoices):
        NEW = 'NEW', 'Novo Pedido'
        CONTACTED = 'CONTACTED', 'Contactado'
        DEMO_SCHEDULED = 'DEMO_SCHEDULED', 'Demonstração Agendada'
        CONVERTED = 'CONVERTED', 'Escola Convertida'
        ARCHIVED = 'ARCHIVED', 'Arquivado'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    director_name = models.CharField(max_length=255, verbose_name="Nome e Cargo do Responsável")
    school_name = models.CharField(max_length=255, verbose_name="Nome da Instituição")
    phone = models.CharField(max_length=40, verbose_name="WhatsApp / Telefone")
    email = models.EmailField(blank=True, verbose_name="E-mail de Contacto")
    province = models.CharField(max_length=60, default="Luanda", verbose_name="Província")
    source = models.CharField(max_length=40, default="LANDING_MODAL", verbose_name="Origem")
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.NEW,
        verbose_name="Estado Comercial",
    )
    notes = models.TextField(blank=True, verbose_name="Notas Internas")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Pedido de Demonstração"
        verbose_name_plural = "Pedidos de Demonstração"
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.school_name} — {self.director_name} ({self.status})"
