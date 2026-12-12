"""Owner: Ayan. Erorile din core, transformate în răspunsuri HTTP {"detail": ...} în main.py."""


class CoreError(Exception):
    status = 400

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotFound(CoreError):
    status = 404


class Invalid(CoreError, ValueError):
    """ValueError ca tool-urile asistentului (Petru) să o poată prinde generic."""

    status = 400


class Conflict(CoreError):
    status = 409


class Unauthorized(CoreError):
    status = 401


class TooManyRequests(CoreError):
    status = 429


class Forbidden(CoreError):
    status = 403


class Unprocessable(CoreError):
    """Datele sunt înțelese, dar nu respectă o regulă (de exemplu prețul de revânzare peste cel plătit)."""

    status = 422
