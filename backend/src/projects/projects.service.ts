import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project } from '../entities/project.entity';
import { Task } from '../entities/task.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private projectsRepository: Repository<Project>,
    @InjectRepository(Task)
    private tasksRepository: Repository<Task>,
  ) {}

  async create(createProjectDto: CreateProjectDto): Promise<Project> {
    const project = this.projectsRepository.create(createProjectDto);
    return await this.projectsRepository.save(project);
  }

  async findAll(): Promise<Project[]> {
    return await this.projectsRepository.find({ relations: ['tasks'] });
  }

  async findOne(id: number): Promise<Project> {
    const project = await this.projectsRepository.findOne({ 
      where: { id }, 
      relations: ['tasks', 'tasks.user'] 
    });

    if (!project) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
    return project;
  }

  async update(id: number, updateProjectDto: UpdateProjectDto): Promise<Project> {
    if (!updateProjectDto || Object.keys(updateProjectDto).length === 0) {
      throw new BadRequestException('Provide at least one field to update.');
    }

    await this.findOne(id);
    await this.projectsRepository.update(id, updateProjectDto);
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    await this.findOne(id);

    // delete dependent tasks first to avoid FK constraint issues in existing SQLite DBs
    await this.tasksRepository.delete({ projectId: id });
    await this.projectsRepository.delete(id);
  }
}
