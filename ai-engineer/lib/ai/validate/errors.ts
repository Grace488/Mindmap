export class ParseFailure extends Error {
  constructor(message = "Keluaran JSON tidak dapat diekstrak.") {
    super(message);
    this.name = "ParseFailure";
  }
}

export class NormalizeFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NormalizeFailure";
  }
}
