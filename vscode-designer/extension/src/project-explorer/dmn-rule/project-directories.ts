import path from 'path';
import { extensionLogOutputChannel } from '../../base/extension-output-channel';
import type { ProjectBean } from '../../engine/api/generated/client';
import { IvyEngineManager } from '../../engine/engine-manager';

const normalizedDirectory = (directory: string) =>
  process.platform === 'win32' ? path.resolve(directory).toLowerCase() : path.resolve(directory);

const isSameDirectory = (first: string, second: string) => normalizedDirectory(first) === normalizedDirectory(second);

const requiredProjects = (project: ProjectBean, allProjects: ProjectBean[]) => {
  const projectsById = new Map(allProjects.map(candidate => [candidate.id.id, candidate]));
  const visitedIds = new Set([project.id.id]);
  const required: ProjectBean[] = [];
  const queue = [project];
  for (let current = queue.shift(); current; current = queue.shift()) {
    for (const dependency of current.dependencies) {
      const requiredProject = projectsById.get(dependency.id);
      if (requiredProject && !visitedIds.has(requiredProject.id.id)) {
        visitedIds.add(requiredProject.id.id);
        required.push(requiredProject);
        queue.push(requiredProject);
      }
    }
  }
  return required;
};

/** @returns the directory of the project, followed by those of the projects it requires, directly or not */
export const projectDirectoriesWithRequired = async (projectDirectory: string) => {
  try {
    const allProjects = (await IvyEngineManager.instance.projects(true)) ?? [];
    const project = allProjects.find(candidate => isSameDirectory(candidate.projectDirectory, projectDirectory));
    const required = project ? requiredProjects(project, allProjects) : [];
    // a packed project has no data class files to read
    const unpacked = required.filter(candidate => !candidate.id.isIar && candidate.projectDirectory);
    return [projectDirectory, ...unpacked.map(candidate => candidate.projectDirectory)];
  } catch (error) {
    extensionLogOutputChannel.warn(
      `The projects that ${projectDirectory} requires are unknown, only its own data classes are offered: ${error}`
    );
    return [projectDirectory];
  }
};
