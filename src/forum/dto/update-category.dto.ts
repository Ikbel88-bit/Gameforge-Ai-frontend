import { IsString, IsOptional, IsInt, Min, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateCategoryDto {
    @ApiProperty({ description: 'Category name', required: false })
    @IsOptional()
    @IsString()
    name?: string;

    @ApiProperty({ description: 'Category description', required: false })
    @IsOptional()
    @IsString()
    description?: string;

    @ApiProperty({ description: 'URL-friendly slug', required: false })
    @IsOptional()
    @IsString()
    @Matches(/^[a-z0-9-]+$/, { message: 'Slug must contain only lowercase letters, numbers, and hyphens' })
    slug?: string;

    @ApiProperty({ description: 'Icon name or emoji', required: false })
    @IsOptional()
    @IsString()
    icon?: string;

    @ApiProperty({ description: 'Color hex code (e.g., #FF5733)', required: false })
    @IsOptional()
    @IsString()
    @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'Color must be a valid hex code' })
    color?: string;

    @ApiProperty({ description: 'Parent category ID for subcategories', required: false })
    @IsOptional()
    @IsString()
    parentCategoryId?: string;

    @ApiProperty({ description: 'Display order', required: false })
    @IsOptional()
    @IsInt()
    @Min(0)
    order?: number;

    @ApiProperty({ description: 'Is category visible', required: false })
    @IsOptional()
    isVisible?: boolean;
}
