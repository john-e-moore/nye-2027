declare module "heic-decode" {
  type Frame = {
    width: number;
    height: number;
    decode(): Promise<{ data: Uint8ClampedArray<ArrayBuffer> }>;
  };
  const heic: { all(options: { buffer: Uint8Array }): Promise<Frame[] & { dispose(): void }> };
  export default heic;
}
