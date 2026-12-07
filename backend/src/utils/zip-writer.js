import { crc32, deflateRawSync } from 'node:zlib'

/**
 * A small streaming ZIP writer: each file is added whole (compressed in
 * memory) and written straight to `out`, so a big archive never sits in memory
 * at once. File names are UTF-8, so Arabic names open correctly. No ZIP64, so
 * the archive must stay under 4 GB.
 */
export class ZipWriter {
  constructor(out) {
    this.out = out
    this.offset = 0
    this.entries = []
  }

  async write(buffer) {
    this.offset += buffer.length
    if (!this.out.write(buffer)) {
      await new Promise((resolve, reject) => {
        const cleanup = () => { this.out.off('drain', done); this.out.off('close', closed); this.out.off('error', failed) }
        const done = () => { cleanup(); resolve() }
        const closed = () => { cleanup(); reject(new Error('The download was closed')) }
        const failed = (error) => { cleanup(); reject(error) }
        this.out.on('drain', done)
        this.out.on('close', closed)
        this.out.on('error', failed)
      })
    }
  }

  /** `compress: false` for files that are already compressed, such as JPEG photos. */
  async add(name, content, { compress = true, date = new Date() } = {}) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const packed = compress ? deflateRawSync(data) : data
    const method = compress ? 8 : 0
    const nameBytes = Buffer.from(name, 'utf8')
    const { time, day } = dosDateTime(date)
    const checksum = crc32(data)
    if (this.offset + packed.length + nameBytes.length + 30 > 0xffffffff) {
      throw new Error('The export is too large for a ZIP file')
    }

    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(20, 4) // version needed
    header.writeUInt16LE(0x0800, 6) // UTF-8 names
    header.writeUInt16LE(method, 8)
    header.writeUInt16LE(time, 10)
    header.writeUInt16LE(day, 12)
    header.writeUInt32LE(checksum, 14)
    header.writeUInt32LE(packed.length, 18)
    header.writeUInt32LE(data.length, 22)
    header.writeUInt16LE(nameBytes.length, 26)
    header.writeUInt16LE(0, 28)

    this.entries.push({ nameBytes, method, time, day, checksum, packedSize: packed.length, size: data.length, offset: this.offset })
    await this.write(Buffer.concat([header, nameBytes]))
    await this.write(packed)
  }

  async finish() {
    const start = this.offset
    for (const entry of this.entries) {
      const record = Buffer.alloc(46)
      record.writeUInt32LE(0x02014b50, 0)
      record.writeUInt16LE(20, 4) // made by
      record.writeUInt16LE(20, 6) // version needed
      record.writeUInt16LE(0x0800, 8)
      record.writeUInt16LE(entry.method, 10)
      record.writeUInt16LE(entry.time, 12)
      record.writeUInt16LE(entry.day, 14)
      record.writeUInt32LE(entry.checksum, 16)
      record.writeUInt32LE(entry.packedSize, 20)
      record.writeUInt32LE(entry.size, 24)
      record.writeUInt16LE(entry.nameBytes.length, 28)
      // extra, comment, disk, internal attributes and external attributes stay 0
      record.writeUInt32LE(entry.offset, 42)
      await this.write(Buffer.concat([record, entry.nameBytes]))
    }
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(this.entries.length, 8)
    end.writeUInt16LE(this.entries.length, 10)
    end.writeUInt32LE(this.offset - start, 12)
    end.writeUInt32LE(start, 16)
    await this.write(end)
  }
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear())
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    day: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  }
}
