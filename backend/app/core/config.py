from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "Arulmigu Manakula Vinayagar API"
    DATABASE_URL: str
    SUPABASE_URL: str
    SUPABASE_ANON_KEY: str
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    JWT_SECRET: str
    ALLOWED_ORIGINS: str = ""
    # Razorpay Settings
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    
    # Email Settings (Resend HTTPS preferred on Render Free tier; SMTP fallback)
    RESEND_API_KEY: str = ""
    RESEND_FROM_EMAIL: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "Arulmigu Manakula Vinayagar Devasthanam"

    # OTP & Resend Quota Settings
    OTP_DAILY_LIMIT: int = 100
    EMAIL_MONTHLY_LIMIT: int = 3000
    OTP_COOLDOWN_SECONDS: int = 40
    OTP_PER_EMAIL_DAILY_LIMIT: int = 3
    OTP_EXPIRY_MINUTES: int = 10

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
