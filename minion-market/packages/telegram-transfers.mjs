import { randomUUID } from "node:crypto";

const VALID_FOR_MS = 120000;
const SEND_TIMEOUT_MS = 30000;

export class TelegramTransfers {
  constructor(repo, api, { owner, connection, now = Date.now }) {
    this.repo = repo;
    this.api = api;
    this.owner = owner;
    this.connection = connection;
    this.now = now;
  }

  async initialize() {
    await this.repo.exec(`
      CREATE TABLE IF NOT EXISTS telegram_gift_transfers (
        id TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        connection TEXT NOT NULL,
        owned_id TEXT NOT NULL,
        slug TEXT NOT NULL,
        recipient TEXT NOT NULL,
        stars BIGINT NOT NULL,
        expires BIGINT NOT NULL,
        started BIGINT,
        status TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS telegram_gift_one_pending_send
        ON telegram_gift_transfers(connection, owned_id)
        WHERE status IN ('sending','unknown','sent');
    `);
  }

  async snapshot(user) {
    if (String(user) !== this.owner) throw Error("Нет доступа к подаркам аккаунта");
    const snapshot = await this.api.custody(this.connection, this.owner);
    if (!snapshot.transferAllowed) throw Error("Подключите право на передачу подарков в Telegram");
    return snapshot;
  }

  fee(snapshot, gift) {
    const stars = gift?.transferStars;
    if (!gift?.canTransfer ||
        (gift.nextTransferDate !== null &&
          (!Number.isSafeInteger(gift.nextTransferDate) || gift.nextTransferDate * 1000 > this.now())) ||
        !Number.isSafeInteger(stars) || stars < 0 ||
        (stars > 0 && !snapshot.paidTransferAllowed)) return null;
    return stars;
  }

  async inventory(user) {
    const snapshot = await this.snapshot(user);
    const previous = await this.repo.all(
      "SELECT id, slug, recipient, started, status FROM telegram_gift_transfers WHERE owner=? AND connection=? AND status<>'quoted' ORDER BY started DESC LIMIT 20",
      this.owner, this.connection,
    );
    return {
      items: snapshot.items.map(gift => ({
        slug: gift.slug,
        collection: gift.collection,
        number: gift.number,
        transferStars: this.fee(snapshot, gift),
      })),
      previous: previous.map(row => ({
        id: row.id, slug: row.slug, recipient: row.recipient, status: this.status(row),
      })),
    };
  }

  status(row) {
    return row.status === "sending" && this.now() - Number(row.started) > SEND_TIMEOUT_MS
      ? "unknown" : row.status;
  }

  async quote(user, { slug, recipient }) {
    if (typeof slug !== "string" || !/^[a-zA-Z][a-zA-Z0-9_-]{1,119}$/.test(slug) ||
        typeof recipient !== "string" || !/^[1-9]\d{0,15}$/.test(recipient) ||
        !Number.isSafeInteger(Number(recipient)) || recipient === this.owner)
      throw Error("Проверьте подарок и Telegram ID получателя");
    const snapshot = await this.snapshot(user);
    const gift = snapshot.items.find(item => item.slug === slug);
    const stars = this.fee(snapshot, gift);
    if (stars === null) throw Error("Telegram не разрешает передачу этого подарка");
    const chat = await this.api.call("getChat", { chat_id: Number(recipient) });
    if (chat?.type !== "private" || String(chat.id) !== recipient)
      throw Error("Не удалось подтвердить личный чат получателя");
    const id = randomUUID();
    const expires = this.now() + VALID_FOR_MS;
    await this.repo.tx(async () => {
      await this.repo.run("DELETE FROM telegram_gift_transfers WHERE status='quoted' AND expires<=?", this.now());
      await this.repo.run(
        "INSERT INTO telegram_gift_transfers (id,owner,connection,owned_id,slug,recipient,stars,expires,status) VALUES (?,?,?,?,?,?,?,?,'quoted')",
        id, this.owner, this.connection, gift.ownedGiftId, gift.slug, recipient, stars, expires,
      );
    });
    return {
      id, slug, recipient, stars, expires,
      name: [chat.first_name, chat.last_name].filter(Boolean).join(" ").slice(0, 150),
      username: typeof chat.username === "string" ? chat.username.slice(0, 40) : null,
    };
  }

  async send(user, id) {
    if (String(user) !== this.owner || typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
      throw Error("Подтверждение передачи недоступно");
    const read = () => this.repo.get("SELECT * FROM telegram_gift_transfers WHERE id=? AND owner=? AND connection=?", id, this.owner, this.connection);
    const row = await read();
    if (!row) throw Error("Подтверждение передачи недоступно");
    if (row.status !== "quoted") return { status: this.status(row) };
    if (Number(row.expires) <= this.now()) throw Error("Подтверждение истекло");
    const snapshot = await this.snapshot(user);
    const gift = snapshot.items.find(item => item.ownedGiftId === row.owned_id && item.slug === row.slug);
    if (this.fee(snapshot, gift) !== Number(row.stars))
      throw Error("Доступность или стоимость передачи изменилась");
    const status = await this.repo.tx(async () => {
      const current = await read();
      if (!current || Number(current.expires) <= this.now()) throw Error("Подтверждение истекло");
      if (current.status !== "quoted") return this.status(current);
      const other = await this.repo.get(
        "SELECT id FROM telegram_gift_transfers WHERE connection=? AND owned_id=? AND status IN ('sending','unknown','sent')",
        this.connection, row.owned_id,
      );
      if (other) throw Error("По этому подарку уже есть передача. Проверьте историю.");
      await this.repo.run("UPDATE telegram_gift_transfers SET status='sending', started=? WHERE id=?", this.now(), id);
      return null;
    });
    if (status) return { status };
    let result = "unknown";
    try {
      const response = await this.api.call("transferGift", {
        business_connection_id: this.connection,
        owned_gift_id: row.owned_id,
        new_owner_chat_id: Number(row.recipient),
        star_count: Number(row.stars),
      });
      if (response === true) result = "sent";
    } catch (error) {
      if (error.telegramRejected === true) result = "rejected";
      // A timeout can follow a successful transfer. Keep the gift locked for review.
    }
    await this.repo.run("UPDATE telegram_gift_transfers SET status=? WHERE id=?", result, id);
    return { status: result };
  }
}
