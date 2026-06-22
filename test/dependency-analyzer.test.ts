import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { DependencyAnalyzer } from '../src/analyzers/dependency-analyzer';
import { DeclaredDependency, UnusedDependency, AnalysisMode } from '../src/types';

describe('DependencyAnalyzer', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-detector-analyzer-test-'));

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('getNodeDependencies', () => {
    it('should parse package.json correctly', async () => {
      const pkgJson = {
        name: 'test-project',
        version: '1.0.0',
        dependencies: {
          'lodash': '^4.17.0',
          'express': '^4.18.0'
        },
        devDependencies: {
          'jest': '^29.0.0',
          '@types/node': '^20.0.0'
        }
      };
      
      const projectDir = path.join(tempDir, 'node-project');
      fs.mkdirSync(projectDir);
      fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify(pkgJson));
      
      const analyzer = new DependencyAnalyzer(projectDir, 'javascript');
      const deps = await analyzer.getDeclaredDependencies();
      
      expect(deps.length).toBe(4);
      
      const lodash = deps.find(d => d.name === 'lodash');
      expect(lodash).toBeDefined();
      expect(lodash?.version).toBe('^4.17.0');
      expect(lodash?.type).toBe('production');
      
      const jest = deps.find(d => d.name === 'jest');
      expect(jest).toBeDefined();
      expect(jest?.version).toBe('^29.0.0');
      expect(jest?.type).toBe('development');
    });

    it('should handle optional and peer dependencies', async () => {
      const pkgJson = {
        name: 'test-project',
        version: '1.0.0',
        optionalDependencies: {
          'fsevents': '^2.3.0'
        },
        peerDependencies: {
          'react': '^18.0.0'
        }
      };
      
      const projectDir = path.join(tempDir, 'node-project-2');
      fs.mkdirSync(projectDir);
      fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify(pkgJson));
      
      const analyzer = new DependencyAnalyzer(projectDir, 'javascript');
      const deps = await analyzer.getDeclaredDependencies();
      
      expect(deps.length).toBe(2);
      
      const fsevents = deps.find(d => d.name === 'fsevents');
      expect(fsevents?.type).toBe('optional');
      
      const react = deps.find(d => d.name === 'react');
      expect(react?.type).toBe('peer');
    });
  });

  describe('getPythonDependencies', () => {
    it('should parse requirements.txt correctly', async () => {
      const projectDir = path.join(tempDir, 'python-project');
      fs.mkdirSync(projectDir);
      
      const requirements = `
# This is a comment
requests==2.28.0
flask>=2.0.0
numpy
pandas<2.0.0,>=1.5.0
-r other-requirements.txt
-e git+https://github.com/user/repo.git
`;
      
      fs.writeFileSync(path.join(projectDir, 'requirements.txt'), requirements);
      
      const analyzer = new DependencyAnalyzer(projectDir, 'python');
      const deps = await analyzer.getDeclaredDependencies();
      
      expect(deps.length).toBe(4);
      
      const requests = deps.find(d => d.name === 'requests');
      expect(requests?.version).toBe('==2.28.0');
      expect(requests?.type).toBe('production');
      
      const flask = deps.find(d => d.name === 'flask');
      expect(flask?.version).toBe('>=2.0.0');
      
      const numpy = deps.find(d => d.name === 'numpy');
      expect(numpy?.version).toBe('*');
    });

    it('should parse pyproject.toml correctly', async () => {
      const projectDir = path.join(tempDir, 'python-project-2');
      fs.mkdirSync(projectDir);
      
      const pyproject = `
[build-system]
requires = ["setuptools>=61.0"]
build-backend = "setuptools.build_meta"

[project]
name = "my-project"
version = "1.0.0"
dependencies = [
  "requests>=2.28.0",
  "flask>=2.0.0"
]

[project.optional-dependencies]
dev = [
  "pytest>=7.0.0",
  "black>=22.0.0"
]
`;
      
      fs.writeFileSync(path.join(projectDir, 'pyproject.toml'), pyproject);
      
      const analyzer = new DependencyAnalyzer(projectDir, 'python');
      const deps = await analyzer.getDeclaredDependencies();
      
      expect(deps.length).toBe(4);
      
      const requests = deps.find(d => d.name === 'requests');
      expect(requests?.type).toBe('production');
      
      const pytest = deps.find(d => d.name === 'pytest');
      expect(pytest?.type).toBe('development');
    });
  });

  describe('analyze', () => {
    const declaredDeps: DeclaredDependency[] = [
      { name: 'lodash', version: '^4.17.0', type: 'production', source: 'package.json' },
      { name: 'express', version: '^4.18.0', type: 'production', source: 'package.json' },
      { name: 'unused-pkg', version: '^1.0.0', type: 'production', source: 'package.json' },
      { name: 'jest', version: '^29.0.0', type: 'development', source: 'package.json' },
      { name: 'unused-dev', version: '^1.0.0', type: 'development', source: 'package.json' },
      { name: '@types/lodash', version: '^4.14.0', type: 'development', source: 'package.json' }
    ];

    it('should identify unused dependencies in static-only mode', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      
      const result = analyzer.analyze({
        declaredDependencies: declaredDeps,
        staticUsed: ['lodash', 'express', 'jest', '@types/lodash'],
        dynamicUsed: [],
        scannedFiles: 10,
        mode: 'static'
      });
      
      expect(result.unusedDependencies.length).toBe(1);
      expect(result.unusedDependencies[0].name).toBe('unused-pkg');
      expect(result.unusedDependencies[0].confidence).toBe('high');
      
      expect(result.potentiallyUnused.length).toBe(1);
      expect(result.potentiallyUnused[0].name).toBe('unused-dev');
      expect(result.potentiallyUnused[0].confidence).toBe('medium');
    });

    it('should identify unused dependencies in dynamic-only mode', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      
      const result = analyzer.analyze({
        declaredDependencies: declaredDeps,
        staticUsed: [],
        dynamicUsed: ['lodash', 'express', 'jest'],
        scannedFiles: 0,
        mode: 'dynamic'
      });
      
      expect(result.unusedDependencies.length).toBe(0);
      expect(result.potentiallyUnused.length).toBe(3);
      
      const unusedPkg = result.potentiallyUnused.find(d => d.name === 'unused-pkg');
      const unusedDev = result.potentiallyUnused.find(d => d.name === 'unused-dev');
      const typesLodash = result.potentiallyUnused.find(d => d.name === '@types/lodash');
      
      expect(unusedPkg?.confidence).toBe('medium');
      expect(unusedDev?.confidence).toBe('medium');
      expect(typesLodash?.confidence).toBe('low');
    });

    it('should identify unused dependencies in both mode', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      
      const result = analyzer.analyze({
        declaredDependencies: declaredDeps,
        staticUsed: ['lodash', 'express'],
        dynamicUsed: ['lodash', 'express', 'jest', '@types/lodash'],
        scannedFiles: 10,
        mode: 'both'
      });
      
      expect(result.unusedDependencies.length).toBe(1);
      expect(result.unusedDependencies[0].name).toBe('unused-pkg');
      expect(result.unusedDependencies[0].confidence).toBe('high');
      
      expect(result.combinedUsed).toContain('lodash');
      expect(result.combinedUsed).toContain('express');
      expect(result.combinedUsed).toContain('jest');
      expect(result.combinedUsed).toContain('@types/lodash');
    });

    it('should handle dynamic-only detections correctly', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      
      const result = analyzer.analyze({
        declaredDependencies: declaredDeps,
        staticUsed: ['lodash', 'express'],
        dynamicUsed: ['lodash', 'express', 'dyn-only-pkg'],
        scannedFiles: 10,
        mode: 'both'
      });
      
      expect(result.dynamicUsed).toContain('dyn-only-pkg');
      expect(result.combinedUsed).toContain('dyn-only-pkg');
    });

    it('should mark type definitions as low confidence for dynamic loading', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      
      const result = analyzer.analyze({
        declaredDependencies: declaredDeps,
        staticUsed: ['lodash', 'express', 'jest'],
        dynamicUsed: ['lodash', 'express', 'jest'],
        scannedFiles: 10,
        mode: 'static'
      });
      
      const typesLodash = result.potentiallyUnused.find(d => d.name === '@types/lodash');
      expect(typesLodash).toBeDefined();
      expect(typesLodash?.confidence).toBe('low');
    });

    it('should calculate summary correctly', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      
      const result = analyzer.analyze({
        declaredDependencies: declaredDeps,
        staticUsed: ['lodash', 'express', 'jest', '@types/lodash'],
        dynamicUsed: [],
        scannedFiles: 10,
        mode: 'static'
      });
      
      expect(result.summary.totalDeclared).toBe(6);
      expect(result.summary.totalUsed).toBe(4);
      expect(result.summary.totalUnused).toBe(1);
      expect(result.summary.totalPotentiallyUnused).toBe(1);
      expect(result.summary.scannedFiles).toBe(10);
      expect(result.summary.analysisMode).toBe('static');
    });
  });

  describe('calculateConfidence', () => {
    const createDep = (name: string, type: 'production' | 'development'): DeclaredDependency => ({
      name,
      version: '1.0.0',
      type,
      source: 'test'
    });

    it('should return high confidence for unused production deps in static mode', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      const dep = createDep('test-pkg', 'production');
      
      const confidence = (analyzer as any).calculateConfidence(dep, false, false, 'static' as AnalysisMode);
      expect(confidence).toBe('high');
    });

    it('should return medium confidence for unused dev deps in static mode', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      const dep = createDep('test-pkg', 'development');
      
      const confidence = (analyzer as any).calculateConfidence(dep, false, false, 'static' as AnalysisMode);
      expect(confidence).toBe('medium');
    });

    it('should return low confidence for type definitions', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      const dep = createDep('@types/node', 'development');
      
      const confidence = (analyzer as any).calculateConfidence(dep, false, false, 'static' as AnalysisMode);
      expect(confidence).toBe('low');
    });

    it('should return high confidence for unused deps in both mode', () => {
      const analyzer = new DependencyAnalyzer(tempDir, 'javascript');
      const dep = createDep('test-pkg', 'production');
      
      const confidence = (analyzer as any).calculateConfidence(dep, false, false, 'both' as AnalysisMode);
      expect(confidence).toBe('high');
    });
  });
});
