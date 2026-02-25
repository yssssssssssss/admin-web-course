declare module 'crypto-browserify' {
  export function createHash(algorithm: string): {
    update(data: string | Buffer): any;
    digest(encoding?: string): string | Buffer;
  };
  // 可以根据需要添加其他crypto模块的方法声明
}