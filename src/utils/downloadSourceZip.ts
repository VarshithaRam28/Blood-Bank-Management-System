export interface ProjectFileItem {
  path: string;
  size: number;
  category: string;
}

export interface ProjectManifest {
  projectName: string;
  archiveFilename: string;
  totalFiles: number;
  totalBytes: number;
  files: ProjectFileItem[];
}

export async function downloadProjectSourceZip(): Promise<void> {
  const res = await fetch('/api/project/download-zip');
  if (!res.ok) {
    let message = 'Unable to generate source code ZIP archive.';
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'bengaluru-blood-bank-source.zip';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
