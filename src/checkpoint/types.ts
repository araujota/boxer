export interface CheckpointMetadata {
  id: string;
  vmName: string;
  createdAt: string;
  label: string;
  packageSelections: string;
  installedPackageCount: number;
  debFilesPresent: string[];
  aptSourcesList: string;
  aptSourcesD: string[];
  customNotes?: string;
}

export interface CheckpointRestoreResult {
  success: boolean;
  packagesAdded: number;
  packagesRemoved: number;
  errors: string[];
  output: string;
}
