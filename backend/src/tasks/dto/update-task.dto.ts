import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString } from 'class-validator';

export class UpdateTaskDto {
  @ApiPropertyOptional({ example: 'Design homepage mockup' })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ example: 'Create wireframes and high-fidelity mockups' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 'todo', enum: ['todo', 'in-progress', 'completed'] })
  @IsString()
  @IsIn(['todo', 'in-progress', 'completed'])
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ example: '2026-01-20' })
  @IsDateString()
  @IsOptional()
  deadline?: string;

  @ApiPropertyOptional({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @IsOptional()
  projectId?: number;

  @ApiPropertyOptional({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @IsOptional()
  userId?: number;
}
