import * as path from 'path';
import { Language, StaticScanResult } from '../types';
import { findFiles } from '../utils/file-utils';
import { JsTsScanner } from './jsts-scanner';
import { PythonScanner } from './python-scanner';

export interface StaticScanOptions {
  include: string[];
  exclude: string[];
}

export class StaticScanner {
  private cwd: string;
  private language: Language;

  constructor(cwd: string, language: Language) {
    this.cwd = cwd;
    this.language = language;
  }

  async scan(options: StaticScanOptions): Promise<StaticScanResult> {
    const patterns = this.getFilePatterns(options.include);
    const files = await findFiles(patterns, this.cwd, options.exclude);
    
    const usedDeps = new Set<string>();
    const importLocations: Record<string, string[]> = {};

    for (const file of files) {
      const fileImports = await this.scanFile(file);
      
      for (const imp of fileImports) {
        usedDeps.add(imp.packageName);
        if (!importLocations[imp.packageName]) {
          importLocations[imp.packageName] = [];
        }
        importLocations[imp.packageName].push(imp.location);
      }
    }

    return {
      usedDependencies: Array.from(usedDeps),
      scannedFiles: files,
      importLocations
    };
  }

  private getFilePatterns(include: string[]): string[] {
    if (include.length > 0) {
      return include;
    }

    switch (this.language) {
      case 'javascript':
        return ['**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs'];
      case 'typescript':
        return ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'];
      case 'python':
        return ['**/*.py'];
      default:
        return ['**/*.{js,jsx,ts,tsx,mjs,cjs}', '**/*.py'];
    }
  }

  private async scanFile(file: string): Promise<Array<{ packageName: string; location: string }>> {
    const ext = path.extname(file).toLowerCase();
    
    if (['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'].includes(ext)) {
      const scanner = new JsTsScanner();
      return scanner.scanFile(file);
    } else if (ext === '.py') {
      const scanner = new PythonScanner();
      return scanner.scanFile(file);
    }
    
    return [];
  }
}
