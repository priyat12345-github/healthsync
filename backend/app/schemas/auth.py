from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional
from datetime import datetime

class UserBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100, description="Full name of user")
    email: EmailStr = Field(..., description="Unique email address")
    age: Optional[int] = Field(None, ge=1, le=120, description="User age in years")
    gender: Optional[str] = Field(None, max_length=30, description="User gender")
    phone: Optional[str] = Field(None, max_length=20, description="User contact number")

class UserCreate(UserBase):
    password: str = Field(..., min_length=6, max_length=128, description="User password")

class UserLogin(BaseModel):
    email: EmailStr = Field(..., description="Registered email address")
    password: str = Field(..., description="Account password")

class UserProfileUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    age: Optional[int] = Field(None, ge=1, le=120)
    gender: Optional[str] = Field(None, max_length=30)
    phone: Optional[str] = Field(None, max_length=20)

class UserResponse(UserBase):
    id: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
