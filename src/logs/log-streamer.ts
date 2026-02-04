import { execa, type ResultPromise } from "execa";

const DEFAULT_BUFFER_SIZE = 500;

export class LogStreamer {
  private buffer: string[] = [];
  private maxLines: number;
  private process: ResultPromise | null = null;
  private running = false;

  constructor(
    private vmName: string,
    maxLines = DEFAULT_BUFFER_SIZE
  ) {
    this.maxLines = maxLines;
  }

  start(): void {
    if (this.running) return;
    this.running = true;

    this.process = execa(
      "limactl",
      ["shell", this.vmName, "--", "sudo", "journalctl", "-f", "--no-pager", "-o", "short-iso"],
      { reject: false }
    );

    this.process.stdout?.on("data", (chunk: Buffer) => {
      const lines = chunk.toString().split("\n").filter((l) => l.length > 0);
      for (const line of lines) {
        this.buffer.push(line);
        if (this.buffer.length > this.maxLines) {
          this.buffer.shift();
        }
      }
    });

    this.process.catch(() => {
      this.running = false;
    });
  }

  stop(): void {
    this.running = false;
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }

  getLines(count?: number): string[] {
    if (!count || count >= this.buffer.length) {
      return [...this.buffer];
    }
    return this.buffer.slice(-count);
  }

  isRunning(): boolean {
    return this.running;
  }

  clear(): void {
    this.buffer = [];
  }
}
