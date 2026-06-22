export type Language = 'javascript' | 'typescript' | 'python' | 'auto';

export type AnalysisMode = 'static' | 'dynamic' | 'both';

export interface ScanOptions {
  cwd: string;
  language: Language;
  mode: AnalysisMode;
  include: string[];
  exclude: string[];
  testCommand?: string;
  dynamicTimeout?: number;
}

export interface StaticScanResult {
  usedDependencies: string[];
  scannedFiles: string[];
  importLocations: Record<string, string[]>;
}

export interface DynamicTraceResult {
  usedDependencies: string[];
  traceFile: string;
  commandExecuted: string;
  exitCode: number;
  durationMs: number;
}

export interface DeclaredDependency {
  name: string;
  version: string;
  type: 'production' | 'development' | 'optional' | 'peer';
  source: string;
}

export interface UnusedDependency extends DeclaredDependency {
  detectedInStatic: boolean;
  detectedInDynamic: boolean;
  confidence: 'high' | 'medium' | 'low';
}

export interface AnalysisReport {
  declaredDependencies: DeclaredDependency[];
  staticUsed: string[];
  dynamicUsed: string[];
  combinedUsed: string[];
  unusedDependencies: UnusedDependency[];
  potentiallyUnused: UnusedDependency[];
  summary: {
    totalDeclared: number;
    totalUsed: number;
    totalUnused: number;
    totalPotentiallyUnused: number;
    scannedFiles: number;
    analysisMode: AnalysisMode;
  };
}

export interface PackageJson {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
}
