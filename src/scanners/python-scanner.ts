import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { getPackageNameFromImport, isBuiltinModule } from '../utils/file-utils';

interface ImportInfo {
  packageName: string;
  location: string;
}

export class PythonScanner {
  private static pythonScript: string;

  constructor() {
    if (!PythonScanner.pythonScript) {
      PythonScanner.pythonScript = this.generatePythonScript();
    }
  }

  scanFile(filePath: string): ImportInfo[] {
    try {
      const source = fs.readFileSync(filePath, 'utf-8');
      const relativePath = path.relative(process.cwd(), filePath);
      
      const result = execFileSync('python', ['-c', PythonScanner.pythonScript], {
        input: source,
        encoding: 'utf-8',
        timeout: 30000
      });
      
      const imports: ImportInfo[] = [];
      const lines = result.trim().split('\n');
      
      for (const line of lines) {
        if (!line.trim()) continue;
        
        const parts = line.split(':::');
        if (parts.length >= 2) {
          const moduleName = parts[0].trim();
          const lineNum = parseInt(parts[1].trim(), 10);
          
          const pkgName = getPackageNameFromImport(moduleName);
          if (pkgName && !isBuiltinModule(pkgName)) {
            imports.push({
              packageName: pkgName,
              location: `${relativePath}:${lineNum}`
            });
          }
        }
      }
      
      return imports;
    } catch (error) {
      return this.fallbackScan(filePath);
    }
  }

  private fallbackScan(filePath: string): ImportInfo[] {
    const imports: ImportInfo[] = [];
    const source = fs.readFileSync(filePath, 'utf-8');
    const relativePath = path.relative(process.cwd(), filePath);
    const lines = source.split('\n');

    const importRegex = /^\s*(?:from\s+([^\s]+)\s+import|import\s+([^\s]+))/;

    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(importRegex);
      if (match) {
        const moduleName = (match[1] || match[2]).trim();
        
        if (moduleName.startsWith('.')) {
          continue;
        }
        
        const pkgName = getPackageNameFromImport(moduleName);
        
        if (pkgName && !isBuiltinModule(pkgName)) {
          imports.push({
            packageName: pkgName,
            location: `${relativePath}:${i + 1}`
          });
        }
      }
    }

    return imports;
  }

  private generatePythonScript(): string {
    return `
import ast
import sys

source = sys.stdin.read()
tree = ast.parse(source)

for node in ast.walk(tree):
    if isinstance(node, ast.Import):
        for alias in node.names:
            if not alias.name.startswith('.'):
                print(f"{alias.name}:::{node.lineno}")
    elif isinstance(node, ast.ImportFrom):
        if node.module and node.level == 0:
            print(f"{node.module}:::{node.lineno}")
`.trim();
  }
}
