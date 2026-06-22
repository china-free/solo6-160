import * as path from 'path';
import * as os from 'os';
import { spawn, SpawnOptions } from 'child_process';
import { Language, DynamicTraceResult } from '../types';
import { fileExists, readJsonFile, readFile } from '../utils/file-utils';

export interface TraceOptions {
  testCommand?: string;
  timeout?: number;
}

interface TraceData {
  loadedModules: string[];
  timestamp: number;
  projectRoot?: string;
}

export class DynamicTracer {
  private cwd: string;
  private language: Language;

  constructor(cwd: string, language: Language) {
    this.cwd = cwd;
    this.language = language;
  }

  async trace(options: TraceOptions): Promise<DynamicTraceResult> {
    const traceFile = this.getTempTraceFile();
    const testCommand = options.testCommand || this.getDefaultTestCommand();
    const timeout = options.timeout || 300000;

    const startTime = Date.now();
    
    try {
      const exitCode = await this.runWithTracing(testCommand, traceFile, timeout);
      const durationMs = Date.now() - startTime;
      
      const usedDependencies = this.readTraceResult(traceFile);
      
      return {
        usedDependencies,
        traceFile,
        commandExecuted: testCommand,
        exitCode,
        durationMs
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      
      return {
        usedDependencies: [],
        traceFile,
        commandExecuted: testCommand,
        exitCode: -1,
        durationMs
      };
    }
  }

  private getTempTraceFile(): string {
    const tempDir = os.tmpdir();
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return path.join(tempDir, `ghost-detector-trace-${timestamp}-${random}.json`);
  }

  private getDefaultTestCommand(): string {
    if (this.language === 'python') {
      if (fileExists(path.join(this.cwd, 'requirements.txt')) || 
          fileExists(path.join(this.cwd, 'pyproject.toml'))) {
        if (fileExists(path.join(this.cwd, 'pytest.ini')) ||
            fileExists(path.join(this.cwd, 'pyproject.toml'))) {
          return 'python -m pytest -x --tb=short';
        }
        return 'python -m unittest discover';
      }
      return 'python -m unittest discover';
    }

    const pkgPath = path.join(this.cwd, 'package.json');
    if (fileExists(pkgPath)) {
      const pkg = readJsonFile<any>(pkgPath);
      if (pkg.scripts?.test) {
        return 'npm test';
      }
    }
    return 'npm test';
  }

  private async runWithTracing(
    command: string,
    traceFile: string,
    timeout: number
  ): Promise<number> {
    return new Promise((resolve, reject) => {
      const isPython = this.language === 'python';
      const hookPath = isPython 
        ? path.join(__dirname, 'python-hook.py')
        : path.join(__dirname, 'node-hook.js');

      if (!fileExists(hookPath)) {
        reject(new Error(`Hook file not found: ${hookPath}`));
        return;
      }

      const env = {
        ...process.env,
        GHOST_DETECTOR_TRACE_FILE: traceFile,
        GHOST_DETECTOR_PROJECT_ROOT: this.cwd,
        GHOST_DETECTOR_EXCLUDE_NODE_MODULES: 'true'
      };

      let finalCommand: string;
      let args: string[];
      const shell = process.platform === 'win32';

      if (isPython) {
        finalCommand = 'python';
        args = ['-u', '-c', this.getPythonWrapper(command, hookPath)];
      } else {
        finalCommand = this.getNodeCommand(command, hookPath, args = []);
      }

      const options: SpawnOptions = {
        cwd: this.cwd,
        env: env as any,
        stdio: 'inherit',
        shell
      };

      const child = spawn(finalCommand, args, options);

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        setTimeout(() => {
          if (!child.killed) {
            child.kill('SIGKILL');
          }
        }, 5000);
      }, timeout);

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });

      child.on('exit', (code) => {
        clearTimeout(timer);
        resolve(code ?? 0);
      });
    });
  }

  private getNodeCommand(command: string, hookPath: string, _args: string[]): string {
    const cmdParts = command.trim().split(/\s+/);
    const mainCmd = cmdParts[0];
    const restArgs = cmdParts.slice(1).join(' ');

    if (mainCmd === 'npm' || mainCmd === 'npx' || mainCmd === 'yarn') {
      const nodeOptions = `--require "${hookPath}"`;
      const envVar = `NODE_OPTIONS="${nodeOptions}"`;
      
      if (process.platform === 'win32') {
        return `set NODE_OPTIONS=--require "${hookPath}" && ${command}`;
      }
      return `${envVar} ${command}`;
    }

    if (mainCmd === 'node' || mainCmd === 'nodejs') {
      return `node --require "${hookPath}" ${restArgs}`;
    }

    if (process.platform === 'win32') {
      return `set NODE_OPTIONS=--require "${hookPath}" && ${command}`;
    }
    return `NODE_OPTIONS="--require ${hookPath}" ${command}`;
  }

  private getPythonWrapper(command: string, hookPath: string): string {
    const hookContent = readFile(hookPath);
    const escapedHook = hookContent.replace(/'/g, "\\'").replace(/\n/g, '\\n');
    
    const wrapper = `
import sys
import os
import subprocess
import shlex

exec('''${escapedHook}''')

command = ${JSON.stringify(command)}
if sys.platform == 'win32':
    result = subprocess.call(command, shell=True)
else:
    args = shlex.split(command)
    result = subprocess.call(args)

sys.exit(result)
`.trim();

    return wrapper;
  }

  private readTraceResult(traceFile: string): string[] {
    try {
      if (!fileExists(traceFile)) {
        return [];
      }
      
      const data = readJsonFile<TraceData>(traceFile);
      return data.loadedModules || [];
    } catch {
      return [];
    }
  }
}
