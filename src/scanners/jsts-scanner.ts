import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import { getPackageNameFromImport, isBuiltinModule } from '../utils/file-utils';

interface ImportInfo {
  packageName: string;
  location: string;
}

export class JsTsScanner {
  scanFile(filePath: string): ImportInfo[] {
    const imports: ImportInfo[] = [];
    const source = fs.readFileSync(filePath, 'utf-8');
    
    const sourceFile = ts.createSourceFile(
      filePath,
      source,
      ts.ScriptTarget.Latest,
      true
    );

    this.visitNode(sourceFile, filePath, imports);
    
    return imports;
  }

  private visitNode(node: ts.Node, filePath: string, imports: ImportInfo[]): void {
    const relativePath = path.relative(process.cwd(), filePath);

    if (ts.isImportDeclaration(node) && node.moduleSpecifier) {
      const moduleName = this.getStringLiteral(node.moduleSpecifier);
      if (moduleName) {
        const pkgName = getPackageNameFromImport(moduleName);
        if (pkgName && !isBuiltinModule(pkgName)) {
          imports.push({
            packageName: pkgName,
            location: `${relativePath}:${this.getLineNumber(node, filePath)}`
          });
        }
      }
    }

    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const moduleName = this.getStringLiteral(node.moduleSpecifier);
      if (moduleName) {
        const pkgName = getPackageNameFromImport(moduleName);
        if (pkgName && !isBuiltinModule(pkgName)) {
          imports.push({
            packageName: pkgName,
            location: `${relativePath}:${this.getLineNumber(node, filePath)}`
          });
        }
      }
    }

    if (ts.isCallExpression(node)) {
      if (node.expression.getText() === 'require' && node.arguments.length > 0) {
        const arg = node.arguments[0];
        if (ts.isStringLiteral(arg)) {
          const pkgName = getPackageNameFromImport(arg.text);
          if (pkgName && !isBuiltinModule(pkgName)) {
            imports.push({
              packageName: pkgName,
              location: `${relativePath}:${this.getLineNumber(node, filePath)}`
            });
          }
        }
      }

      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length > 0) {
        const arg = node.arguments[0];
        if (ts.isStringLiteral(arg)) {
          const pkgName = getPackageNameFromImport(arg.text);
          if (pkgName && !isBuiltinModule(pkgName)) {
            imports.push({
              packageName: pkgName,
              location: `${relativePath}:${this.getLineNumber(node, filePath)}`
            });
          }
        }
      }

      if (
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.getText() === 'resolve' &&
        node.expression.expression.getText() === 'require' &&
        node.arguments.length > 0
      ) {
        const arg = node.arguments[0];
        if (ts.isStringLiteral(arg)) {
          const pkgName = getPackageNameFromImport(arg.text);
          if (pkgName && !isBuiltinModule(pkgName)) {
            imports.push({
              packageName: pkgName,
              location: `${relativePath}:${this.getLineNumber(node, filePath)}`
            });
          }
        }
      }
    }

    if (ts.isImportTypeNode(node) && node.argument && ts.isLiteralTypeNode(node.argument)) {
      const literal = node.argument.literal;
      if (ts.isStringLiteral(literal)) {
        const pkgName = getPackageNameFromImport(literal.text);
        if (pkgName && !isBuiltinModule(pkgName)) {
          imports.push({
            packageName: pkgName,
            location: `${relativePath}:${this.getLineNumber(node, filePath)}`
          });
        }
      }
    }

    ts.forEachChild(node, (child) => this.visitNode(child, filePath, imports));
  }

  private getStringLiteral(node: ts.Expression): string | undefined {
    if (ts.isStringLiteral(node)) {
      return node.text;
    }
    return undefined;
  }

  private getLineNumber(node: ts.Node, filePath: string): number {
    const source = fs.readFileSync(filePath, 'utf-8');
    const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true);
    const lineAndChar = sourceFile.getLineAndCharacterOfPosition(node.getStart());
    return lineAndChar.line + 1;
  }
}
