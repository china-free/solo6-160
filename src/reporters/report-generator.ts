import chalk from 'chalk';
import { AnalysisReport, UnusedDependency } from '../types';

interface PrintOptions {
  showStatic: boolean;
  showDynamic: boolean;
}

const symbols = {
  check: '✓',
  cross: '✗',
  warning: '⚠',
  info: 'ℹ',
  bullet: '•',
  arrow: '→'
};

export class ReportGenerator {
  print(report: AnalysisReport, options: PrintOptions): void {
    this.printHeader();
    this.printSummary(report);
    
    if (options.showStatic) {
      this.printStaticDetails(report);
    }
    
    if (options.showDynamic) {
      this.printDynamicDetails(report);
    }
    
    if (report.unusedDependencies.length > 0) {
      this.printUnusedDependencies(report.unusedDependencies);
    }
    
    if (report.potentiallyUnused.length > 0) {
      this.printPotentiallyUnused(report.potentiallyUnused);
    }
    
    if (report.unusedDependencies.length === 0 && report.potentiallyUnused.length === 0) {
      this.printNoUnused();
    }
    
    this.printFooter(report);
  }

  private printHeader(): void {
    const title = chalk.bold.cyan(' Ghost Detector ');
    const subtitle = chalk.gray('Unused Dependency Analysis');
    
    console.log('');
    console.log(`  ${chalk.cyan('╔')}${chalk.cyan('═'.repeat(58))}${chalk.cyan('╗')}`);
    console.log(`  ${chalk.cyan('║')}  ${title} ${chalk.gray('-')} ${subtitle}${' '.repeat(60 - title.length - subtitle.length - 6)}${chalk.cyan('║')}`);
    console.log(`  ${chalk.cyan('╚')}${chalk.cyan('═'.repeat(58))}${chalk.cyan('╝')}`);
    console.log('');
  }

  private printSummary(report: AnalysisReport): void {
    const { summary } = report;
    
    console.log(chalk.bold('📊 Analysis Summary'));
    console.log(chalk.gray('─'.repeat(60)));
    
    const rows = [
      { label: 'Total Declared Dependencies', value: summary.totalDeclared, color: 'white' },
      { label: 'Actively Used', value: summary.totalUsed, color: 'green' },
      { label: 'Unused (High Confidence)', value: summary.totalUnused, color: 'red' },
      { label: 'Potentially Unused', value: summary.totalPotentiallyUnused, color: 'yellow' },
      { label: 'Files Scanned', value: summary.scannedFiles, color: 'white' },
      { label: 'Analysis Mode', value: summary.analysisMode.toUpperCase(), color: 'cyan' }
    ];
    
    for (const row of rows) {
      const valueStr = this.colorize(row.value.toString(), row.color as any);
      const padding = 45 - row.label.length;
      console.log(`  ${symbols.bullet} ${row.label}:${' '.repeat(Math.max(0, padding))} ${chalk.bold(valueStr)}`);
    }
    
    console.log('');
  }

  private printStaticDetails(report: AnalysisReport): void {
    if (report.staticUsed.length === 0) return;
    
    console.log(chalk.bold('🔍 Static Analysis Results'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(`  ${chalk.gray(`Found ${chalk.bold(report.staticUsed.length)} dependencies via AST scanning`)}`);
    console.log('');
    
    if (report.staticUsed.length <= 20) {
      const packages = report.staticUsed.slice(0, 20);
      console.log(`  ${chalk.gray('Detected packages:')} ${packages.map(p => chalk.cyan(p)).join(', ')}`);
      console.log('');
    }
  }

  private printDynamicDetails(report: AnalysisReport): void {
    if (report.dynamicUsed.length === 0) return;
    
    console.log(chalk.bold('⚡ Dynamic Tracing Results'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(`  ${chalk.gray(`Found ${chalk.bold(report.dynamicUsed.length)} dependencies via runtime tracing`)}`);
    console.log('');
    
    const staticOnly = report.staticUsed.filter(p => !report.dynamicUsed.includes(p));
    const dynamicOnly = report.dynamicUsed.filter(p => !report.staticUsed.includes(p));
    
    if (dynamicOnly.length > 0) {
      console.log(`  ${chalk.yellow(symbols.info)} ${chalk.bold('Dynamic-only detections')} ${chalk.gray('(caught at runtime but not in static scan):')}`);
      for (const pkg of dynamicOnly.slice(0, 10)) {
        console.log(`     ${chalk.yellow(symbols.arrow)} ${chalk.yellow(pkg)}`);
      }
      if (dynamicOnly.length > 10) {
        console.log(`     ${chalk.gray(`... and ${dynamicOnly.length - 10} more`)}`);
      }
      console.log('');
    }
    
    if (staticOnly.length > 0) {
      console.log(`  ${chalk.blue(symbols.info)} ${chalk.bold('Static-only detections')} ${chalk.gray('(referenced in code but not loaded):')}`);
      for (const pkg of staticOnly.slice(0, 10)) {
        console.log(`     ${chalk.blue(symbols.arrow)} ${chalk.blue(pkg)}`);
      }
      if (staticOnly.length > 10) {
        console.log(`     ${chalk.gray(`... and ${staticOnly.length - 10} more`)}`);
      }
      console.log('');
    }
  }

  private printUnusedDependencies(deps: UnusedDependency[]): void {
    console.log(chalk.bold('🚨 High Confidence - Can Be Safely Removed'));
    console.log(chalk.red('─'.repeat(60)));
    console.log(`  ${chalk.red(`${symbols.cross} ${deps.length} unused dependencies found. These can likely be removed.`)}`);
    console.log('');
    
    const productionDeps = deps.filter(d => d.type === 'production');
    const devDeps = deps.filter(d => d.type === 'development');
    const otherDeps = deps.filter(d => d.type !== 'production' && d.type !== 'development');
    
    if (productionDeps.length > 0) {
      this.printDependencyGroup(productionDeps, 'Production Dependencies', 'red');
    }
    
    if (devDeps.length > 0) {
      this.printDependencyGroup(devDeps, 'Development Dependencies', 'yellow');
    }
    
    if (otherDeps.length > 0) {
      this.printDependencyGroup(otherDeps, 'Other Dependencies', 'gray');
    }
    
    console.log('');
  }

  private printPotentiallyUnused(deps: UnusedDependency[]): void {
    console.log(chalk.bold('⚠️  Medium Confidence - Review Manually'));
    console.log(chalk.yellow('─'.repeat(60)));
    console.log(`  ${chalk.yellow(`${symbols.warning} ${deps.length} potentially unused dependencies. Review before removing.`)}`);
    console.log('');
    
    for (const dep of deps) {
      const typeLabel = this.getTypeLabel(dep.type);
      const confidenceBadge = this.getConfidenceBadge(dep.confidence);
      const reasons: string[] = [];
      
      if (dep.type === 'development') reasons.push('dev dependency');
      if (this.isDynamicPattern(dep.name)) reasons.push('likely loaded dynamically');
      if (!dep.detectedInDynamic) reasons.push('not traced at runtime');
      
      const reasonStr = reasons.length > 0 ? chalk.gray(`(${reasons.join(', ')})`) : '';
      
      console.log(`  ${symbols.bullet} ${chalk.bold(dep.name)} ${chalk.gray(dep.version)} ${typeLabel} ${confidenceBadge} ${reasonStr}`);
    }
    
    console.log('');
  }

  private printDependencyGroup(deps: UnusedDependency[], title: string, color: 'red' | 'yellow' | 'gray'): void {
    console.log(`  ${chalk.bold.underline(title)}`);
    
    for (const dep of deps) {
      const typeLabel = this.getTypeLabel(dep.type);
      const confidenceBadge = this.getConfidenceBadge(dep.confidence);
      const detectInfo = this.getDetectionInfo(dep);
      
      const pkgName = this.colorize(dep.name, color);
      
      console.log(`  ${symbols.cross} ${chalk.bold(pkgName)} ${chalk.gray(dep.version)} ${typeLabel} ${confidenceBadge} ${chalk.gray(detectInfo)}`);
    }
    
    console.log('');
  }

  private printNoUnused(): void {
    console.log(chalk.green.bold('🎉 No Unused Dependencies Found!'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(`  ${chalk.green(symbols.check)} All declared dependencies are actively being used.`);
    console.log(`  ${chalk.gray('Your project is clean and lean!')}`);
    console.log('');
  }

  private printFooter(report: AnalysisReport): void {
    const { summary } = report;
    
    if (summary.totalUnused > 0) {
      console.log(chalk.red.bold('💡 Recommendation'));
      console.log(chalk.gray('─'.repeat(60)));
      console.log(`  ${chalk.red(symbols.info)} Consider running:`);
      console.log(`     ${chalk.cyan('npm uninstall')} ${chalk.gray('[packages]')} ${chalk.gray('for production dependencies')}`);
      console.log(`     ${chalk.cyan('npm uninstall --save-dev')} ${chalk.gray('[packages]')} ${chalk.gray('for dev dependencies')}`);
      console.log('');
      console.log(`  ${chalk.yellow(symbols.warning)} ${chalk.bold('Always test your application after removing dependencies!')}`);
    }
    
    console.log(chalk.gray('─'.repeat(60)));
    console.log(`  ${chalk.gray('Tip: Use ')}${chalk.cyan('--dynamic-only')}${chalk.gray(' or ')}${chalk.cyan('--static-only')}${chalk.gray(' for focused analysis')}`);
    console.log(`  ${chalk.gray('Tip: Use ')}${chalk.cyan('--json')}${chalk.gray(' to get machine-readable output')}`);
    console.log('');
  }

  private colorize(text: string, color: 'red' | 'green' | 'yellow' | 'cyan' | 'white' | 'gray'): string {
    switch (color) {
      case 'red': return chalk.red(text);
      case 'green': return chalk.green(text);
      case 'yellow': return chalk.yellow(text);
      case 'cyan': return chalk.cyan(text);
      case 'gray': return chalk.gray(text);
      default: return text;
    }
  }

  private getTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      production: ' PROD ',
      development: ' DEV  ',
      optional: ' OPT  ',
      peer: ' PEER '
    };
    
    const label = labels[type] || '      ';
    
    switch (type) {
      case 'production':
        return chalk.bgRed.black(label);
      case 'development':
        return chalk.bgYellow.black(label);
      case 'optional':
        return chalk.bgBlack.gray(label);
      case 'peer':
        return chalk.bgBlue.black(label);
      default:
        return chalk.bgBlack.gray(label);
    }
  }

  private getConfidenceBadge(confidence: 'high' | 'medium' | 'low'): string {
    switch (confidence) {
      case 'high': return chalk.bgGreen.black(' HIGH ');
      case 'medium': return chalk.bgYellow.black(' MED  ');
      case 'low': return chalk.bgBlack.gray(' LOW  ');
    }
  }

  private getDetectionInfo(dep: UnusedDependency): string {
    const parts: string[] = [];
    
    if (dep.detectedInStatic) parts.push('static');
    if (dep.detectedInDynamic) parts.push('dynamic');
    
    if (parts.length === 0) {
      return 'not detected in static or dynamic analysis';
    }
    
    return `missed by: ${parts.join(', ')}`;
  }

  private isDynamicPattern(packageName: string): boolean {
    const dynamicPatterns = [
      /^@types\//,
      /-loader$/,
      /-plugin$/,
      /-preset$/,
      /^babel-plugin-/,
      /^eslint-plugin-/,
      /^postcss-/,
      /^webpack-/,
      /^jest-/,
    ];
    
    return dynamicPatterns.some(pattern => pattern.test(packageName));
  }
}
