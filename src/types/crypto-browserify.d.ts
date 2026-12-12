declare module 'crypto-browserify' {
  interface Hash {
    update(data: string | Buffer): this;
    digest(): Buffer;
    digest(encoding: BufferEncoding): string;
  }

  export function createHash(algorithm: string): Hash;
}
