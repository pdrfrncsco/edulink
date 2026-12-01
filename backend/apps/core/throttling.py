class ActionScopedThrottleMixin:
    """Aplica `throttle_scope` específico apenas às actions listadas em `action_throttle_scopes`."""

    action_throttle_scopes: dict[str, str] = {}

    def get_throttles(self):
        scope = self.action_throttle_scopes.get(getattr(self, 'action', None))
        if scope:
            self.throttle_scope = scope
        return super().get_throttles()
