import { Type } from 'class-transformer'
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator'

export class SyncTabDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  id!: string

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string

  @IsString()
  @MaxLength(40_000_000)
  scene!: string
}

export class SyncWorkspaceDto {
  @IsArray()
  @IsString({ each: true })
  tabIds!: string[]

  @IsString()
  activeTabId!: string

  @IsIn(['light', 'dark'])
  theme!: 'light' | 'dark'
}

export class SyncPushDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyncTabDto)
  tabs?: SyncTabDto[]

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deletes?: string[]

  @IsOptional()
  @ValidateNested()
  @Type(() => SyncWorkspaceDto)
  workspace?: SyncWorkspaceDto
}
