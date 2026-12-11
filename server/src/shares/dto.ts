import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator'

export class CreateShareDto {
  /**
   * base64url(version byte + 12-byte IV + AES-GCM ciphertext). The key never
   * reaches the server.
   */
  @IsString()
  @MaxLength(40_000_000)
  @Matches(/^[A-Za-z0-9_-]+$/)
  ciphertext!: string

  @IsOptional()
  @IsString()
  @MaxLength(100)
  mime?: string

  @IsOptional()
  @IsInt()
  @Min(0)
  expiresAt?: number
}
