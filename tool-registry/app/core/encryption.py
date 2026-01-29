"""Encryption utilities."""
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
import base64
from app.core.config import settings


def get_encryption_key() -> bytes:
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=b"moltworker_salt", iterations=100000)
    return base64.urlsafe_b64encode(kdf.derive(settings.ENCRYPTION_KEY.encode()))


def encrypt_data(data: str) -> bytes:
    f = Fernet(get_encryption_key())
    return f.encrypt(data.encode())


def decrypt_data(encrypted_data: bytes) -> str:
    f = Fernet(get_encryption_key())
    return f.decrypt(encrypted_data).decode()
