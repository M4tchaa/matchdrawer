import { IsString, MaxLength, MinLength } from 'class-validator'

export class GoogleSignInDto {
  @IsString()
  @MinLength(20)
  @MaxLength(10_000)
  credential!: string
}
