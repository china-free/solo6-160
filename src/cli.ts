#!/usr/bin/env node

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { runAnalysis } from './index';
import { Language, AnalysisMode } from './types';

const program = new Command();

program
  .name('ghost-detector')
  .description('Detect unused dependencies with static AST analysis and dynamic runtime tracing')
  .version('1.0.0');

program
  .command('scan')
  .description('Scan for unused dependencies')
  .option('-d, --dir <directory>', 'Project directory to scan', process.cwd())
  .option('-l, --language <language>', 'Programming language (auto, javascript, typescript, python)', 'auto')
  .option('-m, --mode <mode>', 'Analysis mode (static, dynamic, both)', 'both')
  .option('-i, --include <patterns...>', 'File patterns to include', [])
  .option('-e, --exclude <patterns...>', 'File patterns to exclude', [])
  .option('-t, --test-command <command>', 'Test command to run for dynamic analysis (e.g., "npm test", "pytest")')
  .option('--timeout <ms>', 'Timeout for dynamic analysis in milliseconds', '300000')
  .option('--no-color', 'Disable colored output')
  .option('--json', 'Output results as JSON')
  .option('--json-file <path>', 'Save JSON output to file')
  .option('--static-only', 'Only perform static analysis (alias for --mode static)')
  .option('--dynamic-only', 'Only perform dynamic analysis (alias for --mode dynamic)')
  .action(async (options) => {
    try {
      const cwd = path.resolve(options.dir);
      let mode: AnalysisMode = options.mode;
      
      if (options.staticOnly) mode = 'static';
      if (options.dynamicOnly) mode = 'dynamic';
      
      const result = await runAnalysis({
        cwd,
        language: options.language as Language,
        mode,
        include: options.include,
        exclude: options.exclude,
        testCommand: options.testCommand,
        dynamicTimeout: parseInt(options.timeout, 10)
      });
      
      if (options.json || options.jsonFile) {
        const jsonOutput = JSON.stringify(result, null, 2);
        
        if (options.jsonFile) {
          const outputPath = path.resolve(options.jsonFile);
          fs.writeFileSync(outputPath, jsonOutput);
          console.log(`Results saved to ${outputPath}`);
        }
        
        if (options.json) {
          console.log(jsonOutput);
        }
      }
      
      if (result.summary.totalUnused > 0) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : String(error));
      process.exitCode = 2;
    }
  });

program
  .command('static')
  .description('Run static analysis only')
  .option('-d, --dir <directory>', 'Project directory to scan', process.cwd())
  .option('-l, --language <language>', 'Programming language', 'auto')
  .option('-i, --include <patterns...>', 'File patterns to include', [])
  .option('-e, --exclude <patterns...>', 'File patterns to exclude', [])
  .option('--json', 'Output results as JSON')
  .action(async (options) => {
    try {
      const cwd = path.resolve(options.dir);
      const result = await runAnalysis({
        cwd,
        language: options.language as Language,
        mode: 'static',
        include: options.include,
        exclude: options.exclude
      });
      
      if (options.json) {
        console.log(JSON.stringify(result, null, 2));
      }
      
      if (result.summary.totalUnused > 0) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : String(error));
      process.exitCode = 2;
    }
  });

program
  .command('dynamic')
  .description('Run dynamic analysis only')
  .option('-d, --dir <directory>', 'Project directory to scan', process.cwd())
  .option('-l, --language <language>', 'Programming language', 'auto')
  .option('-t, --test-command <command>', 'Test command to run', 'npm test')
  .option('--timeout <ms>', 'Timeout in milliseconds', '300000')
  .option('--json', 'Output results as JSON')
  .action(async (options) => {
    try {
      const cwd = path.resolve(options.dir);
      const result = await runAnalysis({
        cwd,
        language: options.language as Language,
        mode: 'dynamic',
        include: [],
        exclude: [],
        testCommand: options.testCommand,
        dynamicTimeout: parseInt(options.timeout, 10)
      });
      
      if (options.json) {
        console.log(JSON.stringify(result, null, 2));
      }
      
      if (result.summary.totalUnused > 0) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : String(error));
      process.exitCode = 2;
    }
  });

program.parse(process.argv);
