// Stockfish in a Web Worker. Scores are always from White's point of view (centipawns).
export type Result = { cp: number; mate: number | null; pv: string[]; best: string };

export class Engine {
  private w = new Worker("/stockfish/stockfish-nnue-16-single.js");
  private done?: (r: Result) => void;
  private last: Result = { cp: 0, mate: null, pv: [], best: "" };
  private sign = 1;
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.w.onmessage = (e) => this.onLine(String(e.data));
    this.w.postMessage("uci");
  }

  private onLine(l: string) {
    const s = l.match(/score (cp|mate) (-?\d+)/);
    if (l.startsWith("info") && s) {
      const raw = +s[2];
      const pv = l.match(/ pv (.+)$/)?.[1].split(" ") ?? this.last.pv;
      this.last =
        s[1] === "cp"
          ? { ...this.last, cp: raw * this.sign, mate: null, pv }
          : { ...this.last, cp: (raw > 0 ? 1 : -1) * 10000 * this.sign, mate: raw * this.sign, pv };
    } else if (l.startsWith("bestmove")) {
      this.done?.({ ...this.last, best: l.split(" ")[1] });
      this.done = undefined;
    }
  }

  private search(fen: string, limit: string) {
    this.sign = fen.split(" ")[1] === "w" ? 1 : -1;
    this.last = { cp: 0, mate: null, pv: [], best: "" };
    return new Promise<Result>((res) => {
      this.done = res;
      this.w.postMessage(`position fen ${fen}`);
      this.w.postMessage(`go ${limit}`);
    });
  }

  // Calls are queued so searches never overlap.
  private go(fen: string, limit: string): Promise<Result> {
    const p = this.queue.then(() => this.search(fen, limit));
    this.queue = p.catch(() => {});
    return p;
  }

  analyze(fen: string, depth = 12) {
    return this.go(fen, `depth ${depth}`);
  }

  // Best move (UCI) for the side to move, limited by thinking time.
  async play(fen: string, ms: number) {
    return (await this.go(fen, `movetime ${ms}`)).best;
  }

  option(name: string, value: string | number) {
    this.w.postMessage(`setoption name ${name} value ${value}`);
  }

  terminate() {
    this.w.terminate();
  }
}
