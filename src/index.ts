import * as path from 'path';
import { ScanOptions, AnalysisReport, Language, PackageJson } from './types';
import { StaticScanner } from './scanners/static-scanner';
import { DynamicTracer } from './tracers/dynamic-tracer';
import { DependencyAnalyzer } from './analyzers/dependency-analyzer';
import { ReportGenerator } from './reporters/report-generator';
import { fileExists, readJsonFile } from './utils/file-utils';

export * from './types';

export async function runAnalysis(options: ScanOptions): Promise<AnalysisReport> {
  const { cwd, mode } = options;
  
  const language = detectLanguage(options.language, cwd);
  
  const analyzer = new DependencyAnalyzer(cwd, language);
  const declaredDeps = await analyzer.getDeclaredDependencies();
  
  let staticUsed: string[] = [];
  let dynamicUsed: string[] = [];
  let scannedFiles: string[] = [];
  
  if (mode === 'static' || mode === 'both') {
    const scanner = new StaticScanner(cwd, language);
    const staticResult = await scanner.scan({
      include: options.include,
      exclude: options.exclude
    });
    staticUsed = staticResult.usedDependencies;
    scannedFiles = staticResult.scannedFiles;
  }
  
  if (mode === 'dynamic' || mode === 'both') {
    const tracer = new DynamicTracer(cwd, language);
    const dynamicResult = await tracer.trace({
      testCommand: options.testCommand,
      timeout: options.dynamicTimeout
    });
    dynamicUsed = dynamicResult.usedDependencies;
  }
  
  const report = analyzer.analyze({
    declaredDependencies: declaredDeps,
    staticUsed,
    dynamicUsed,
    scannedFiles: scannedFiles.length,
    mode
  });
  
  const reporter = new ReportGenerator();
  reporter.print(report, {
    showStatic: mode === 'static' || mode === 'both',
    showDynamic: mode === 'dynamic' || mode === 'both'
  });
  
  return report;
}

function detectLanguage(language: Language, cwd: string): Language {
  if (language !== 'auto') {
    return language;
  }
  
  const hasPackageJson = fileExists(path.join(cwd, 'package.json'));
  const hasRequirementsTxt = fileExists(path.join(cwd, 'requirements.txt'));
  const hasPyprojectToml = fileExists(path.join(cwd, 'pyproject.toml'));
  const hasSetupPy = fileExists(path.join(cwd, 'setup.py'));
  
  if (hasPackageJson) {
    const pkg = readJsonFile<PackageJson>(path.join(cwd, 'package.json'));
    const hasTsDep = pkg.devDependencies?.['typescript'] || pkg.dependencies?.['typescript'];
    return hasTsDep ? 'typescript' : 'javascript';
  }
  
  if (hasRequirementsTxt || hasPyprojectToml || hasSetupPy) {
    return 'python';
  }
  
  return 'javascript';
}
