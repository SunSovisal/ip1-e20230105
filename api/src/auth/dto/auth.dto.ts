import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length } from 'class-validator';
import { trim } from '../../common/transforms.js';

// emails are compared and stored lower-case: " E20230105@Gmail.com " is e20230105@gmail.com
const normalizeEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

// There is no role field: the pipe rejects it with 400 (decision 1).
export class RegisterDto {
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  name: string;

  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  // 72 is the most bcrypt reads (decision 7)
  @IsString()
  @Length(8, 72)
  password: string;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @IsString()
  @Length(8, 72)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @Length(8, 72)
  newPassword: string;

  @IsString()
  confirmPassword: string;
}
