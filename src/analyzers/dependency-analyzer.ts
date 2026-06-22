import * as path from 'path';
import { 
  Language, 
  DeclaredDependency, 
  UnusedDependency, 
  AnalysisReport, 
  AnalysisMode,
  PackageJson 
} from '../types';
import { fileExists, readJsonFile, readFile } from '../utils/file-utils';

interface AnalyzeInput {
  declaredDependencies: DeclaredDependency[];
  staticUsed: string[];
  dynamicUsed: string[];
  scannedFiles: number;
  mode: AnalysisMode;
}

export class DependencyAnalyzer {
  private cwd: string;
  private language: Language;

  constructor(cwd: string, language: Language) {
    this.cwd = cwd;
    this.language = language;
  }

  async getDeclaredDependencies(): Promise<DeclaredDependency[]> {
    if (this.language === 'python') {
      return this.getPythonDependencies();
    }
    return this.getNodeDependencies();
  }

  analyze(input: AnalyzeInput): AnalysisReport {
    const { declaredDependencies, staticUsed, dynamicUsed, scannedFiles, mode } = input;
    
    const staticUsedSet = new Set(staticUsed);
    const dynamicUsedSet = new Set(dynamicUsed);
    const combinedUsed = new Set([...staticUsed, ...dynamicUsed]);
    
    const unusedDependencies: UnusedDependency[] = [];
    const potentiallyUnused: UnusedDependency[] = [];
    
    for (const dep of declaredDependencies) {
      const isUsedInStatic = staticUsedSet.has(dep.name);
      const isUsedInDynamic = dynamicUsedSet.has(dep.name);
      const isUsed = combinedUsed.has(dep.name);
      
      if (!isUsed) {
        const confidence = this.calculateConfidence(dep, isUsedInStatic, isUsedInDynamic, mode);
        
        if (confidence === 'high') {
          unusedDependencies.push({
            ...dep,
            detectedInStatic: isUsedInStatic,
            detectedInDynamic: isUsedInDynamic,
            confidence
          });
        } else {
          potentiallyUnused.push({
            ...dep,
            detectedInStatic: isUsedInStatic,
            detectedInDynamic: isUsedInDynamic,
            confidence
          });
        }
      }
    }
    
    unusedDependencies.sort((a, b) => a.name.localeCompare(b.name));
    potentiallyUnused.sort((a, b) => a.name.localeCompare(b.name));
    
    return {
      declaredDependencies,
      staticUsed: [...staticUsedSet].sort(),
      dynamicUsed: [...dynamicUsedSet].sort(),
      combinedUsed: [...combinedUsed].sort(),
      unusedDependencies,
      potentiallyUnused,
      summary: {
        totalDeclared: declaredDependencies.length,
        totalUsed: combinedUsed.size,
        totalUnused: unusedDependencies.length,
        totalPotentiallyUnused: potentiallyUnused.length,
        scannedFiles,
        analysisMode: mode
      }
    };
  }

  private calculateConfidence(
    dep: DeclaredDependency,
    detectedInStatic: boolean,
    detectedInDynamic: boolean,
    mode: AnalysisMode
  ): 'high' | 'medium' | 'low' {
    if (mode === 'static') {
      if (this.isLikelyUsedDynamically(dep.name)) {
        return 'low';
      }
      if (dep.type === 'development') {
        return 'medium';
      }
      return 'high';
    }
    
    if (mode === 'dynamic') {
      if (this.isLikelyUsedDynamically(dep.name)) {
        return 'low';
      }
      return 'medium';
    }
    
    if (mode === 'both') {
      if (!detectedInStatic && !detectedInDynamic) {
        if (this.isLikelyUsedDynamically(dep.name)) {
          return 'low';
        }
        if (dep.type === 'development') {
          return 'medium';
        }
        return 'high';
      }
    }
    
    return 'low';
  }

  private isLikelyUsedDynamically(packageName: string): boolean {
    const dynamicPatterns = [
      /^@types\//,
      /^types-/,
      /-loader$/,
      /-plugin$/,
      /-preset$/,
      /^babel-plugin-/,
      /^eslint-plugin-/,
      /^postcss-/,
      /^webpack-/,
      /^jest-/,
      /^@babel\/plugin-/,
      /^@babel\/preset-/,
    ];
    
    return dynamicPatterns.some(pattern => pattern.test(packageName));
  }

  private async getNodeDependencies(): Promise<DeclaredDependency[]> {
    const deps: DeclaredDependency[] = [];
    const pkgPath = path.join(this.cwd, 'package.json');
    
    if (!fileExists(pkgPath)) {
      return deps;
    }
    
    const pkg = readJsonFile<PackageJson>(pkgPath);
    
    if (pkg.dependencies) {
      for (const [name, version] of Object.entries(pkg.dependencies)) {
        deps.push({
          name,
          version,
          type: 'production',
          source: 'package.json'
        });
      }
    }
    
    if (pkg.devDependencies) {
      for (const [name, version] of Object.entries(pkg.devDependencies)) {
        deps.push({
          name,
          version,
          type: 'development',
          source: 'package.json'
        });
      }
    }
    
    if (pkg.optionalDependencies) {
      for (const [name, version] of Object.entries(pkg.optionalDependencies)) {
        deps.push({
          name,
          version,
          type: 'optional',
          source: 'package.json'
        });
      }
    }
    
    if (pkg.peerDependencies) {
      for (const [name, version] of Object.entries(pkg.peerDependencies)) {
        deps.push({
          name,
          version,
          type: 'peer',
          source: 'package.json'
        });
      }
    }
    
    return deps;
  }

  private async getPythonDependencies(): Promise<DeclaredDependency[]> {
    const deps: DeclaredDependency[] = [];
    
    const requirementsPath = path.join(this.cwd, 'requirements.txt');
    if (fileExists(requirementsPath)) {
      const reqDeps = this.parseRequirementsTxt(requirementsPath);
      deps.push(...reqDeps);
    }
    
    const pyprojectPath = path.join(this.cwd, 'pyproject.toml');
    if (fileExists(pyprojectPath)) {
      const pyprojectDeps = await this.parsePyprojectToml(pyprojectPath);
      deps.push(...pyprojectDeps);
    }
    
    const setupPyPath = path.join(this.cwd, 'setup.py');
    if (fileExists(setupPyPath) && deps.length === 0) {
      const setupDeps = await this.parseSetupPy(setupPyPath);
      deps.push(...setupDeps);
    }
    
    const seen = new Set<string>();
    return deps.filter(dep => {
      if (seen.has(dep.name)) return false;
      seen.add(dep.name);
      return true;
    });
  }

  private parseRequirementsTxt(filePath: string): DeclaredDependency[] {
    const deps: DeclaredDependency[] = [];
    const content = readFile(filePath);
    const lines = content.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('-')) {
        continue;
      }
      
      const match = trimmed.match(/^([a-zA-Z0-9_.-]+)\s*(?:([<>=!~]+.*))?$/);
      if (match) {
        const name = match[1].replace(/_/g, '-').toLowerCase();
        const version = match[2] || '*';
        
        deps.push({
          name,
          version,
          type: 'production',
          source: 'requirements.txt'
        });
      }
    }
    
    return deps;
  }

  private async parsePyprojectToml(filePath: string): Promise<DeclaredDependency[]> {
    const deps: DeclaredDependency[] = [];
    const content = readFile(filePath);
    
    const depsMatch = content.match(/dependencies\s*=\s*\[(.*?)\]/s);
    if (depsMatch) {
      const depsStr = depsMatch[1];
      const depLines = depsStr.match(/"([^"]+)"|'([^']+)'/g) || [];
      
      for (const depLine of depLines) {
        const depStr = depLine.slice(1, -1);
        const match = depStr.match(/^([a-zA-Z0-9_.-]+)\s*(?:([<>=!~]+.*))?$/);
        if (match) {
          const name = match[1].replace(/_/g, '-').toLowerCase();
          const version = match[2] || '*';
          
          deps.push({
            name,
            version,
            type: 'production',
            source: 'pyproject.toml'
          });
        }
      }
    }
    
    const devDepsMatch = content.match(/\[project\.optional-dependencies\]\s*\n\s*dev\s*=\s*\[(.*?)\]/s);
    if (devDepsMatch) {
      const devDepsStr = devDepsMatch[1];
      const depLines = devDepsStr.match(/"([^"]+)"|'([^']+)'/g) || [];
      
      for (const depLine of depLines) {
        const depStr = depLine.slice(1, -1);
        const match = depStr.match(/^([a-zA-Z0-9_.-]+)\s*(?:([<>=!~]+.*))?$/);
        if (match) {
          const name = match[1].replace(/_/g, '-').toLowerCase();
          const version = match[2] || '*';
          
          deps.push({
            name,
            version,
            type: 'development',
            source: 'pyproject.toml'
          });
        }
      }
    }
    
    return deps;
  }

  private async parseSetupPy(filePath: string): Promise<DeclaredDependency[]> {
    const deps: DeclaredDependency[] = [];
    
    try {
      const { execFileSync } = await import('child_process');
      const script = `
import sys
import ast
import os

setup_path = sys.argv[1]
with open(setup_path, 'r') as f:
    content = f.read()

try:
    tree = ast.parse(content)
    
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            if hasattr(node.func, 'id') and node.func.id == 'setup':
                for keyword in node.keywords:
                    if keyword.arg == 'install_requires':
                        if isinstance(keyword.value, (ast.List, ast.Tuple)):
                            for elt in keyword.value.elts:
                                if isinstance(elt, ast.Constant):
                                    print(f"DEP:{elt.value}")
                    elif keyword.arg == 'extras_require':
                        if isinstance(keyword.value, ast.Dict):
                            for value in keyword.value.values:
                                if isinstance(value, (ast.List, ast.Tuple)):
                                    for elt in value.elts:
                                        if isinstance(elt, ast.Constant):
                                            print(f"DEV_DEP:{elt.value}")
except:
    pass
`.trim();
      
      const result = execFileSync('python', ['-c', script, filePath], {
        encoding: 'utf-8',
        timeout: 10000
      });
      
      const lines = result.trim().split('\n');
      for (const line of lines) {
        if (line.startsWith('DEP:')) {
          const depStr = line.slice(4);
          const match = depStr.match(/^([a-zA-Z0-9_.-]+)\s*(?:([<>=!~]+.*))?$/);
          if (match) {
            const name = match[1].replace(/_/g, '-').toLowerCase();
            const version = match[2] || '*';
            deps.push({
              name,
              version,
              type: 'production',
              source: 'setup.py'
            });
          }
        } else if (line.startsWith('DEV_DEP:')) {
          const depStr = line.slice(8);
          const match = depStr.match(/^([a-zA-Z0-9_.-]+)\s*(?:([<>=!~]+.*))?$/);
          if (match) {
            const name = match[1].replace(/_/g, '-').toLowerCase();
            const version = match[2] || '*';
            deps.push({
              name,
              version,
              type: 'development',
              source: 'setup.py'
            });
          }
        }
      }
    } catch {
      // Silently ignore errors when parsing setup.py
    }
    
    return deps;
  }
}
