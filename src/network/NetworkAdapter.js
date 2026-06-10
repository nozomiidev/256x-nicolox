export class NetworkAdapter {
  constructor({ rtc, bus, store }) {
    this.rtc = rtc;
    this.bus = bus;
    this.store = store;
  }

  async host() {
    return this.rtc.createHostOffer();
  }

  async answer(offerText) {
    return this.rtc.createGuestAnswer(offerText);
  }

  async acceptAnswer(answerText) {
    return this.rtc.acceptHostAnswer(answerText);
  }

  send(type, payload) {
    this.rtc.broadcast(type, payload);
  }

  disconnect() {
    this.rtc.closeAll();
  }
}
