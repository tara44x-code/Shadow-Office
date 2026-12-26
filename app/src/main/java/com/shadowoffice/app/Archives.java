package com.shadowoffice.app;

import com.github.junrar.Archive;
import com.github.junrar.UnrarCallback;
import com.github.junrar.io.SeekableReadOnlyByteChannel;
import com.github.junrar.rarfile.FileHeader;
import com.github.junrar.volume.Volume;
import com.github.junrar.volume.VolumeManager;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.Closeable;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.SequenceInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.zip.CRC32;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** يقرأ ملفات ZIP و RAR من مكانها: يفتح الفهرس فقط، ثم يسحب الملف المطلوب وحده. بلا أي اعتماد على أندرويد */
abstract class Archives implements Closeable {
    static final class BadPassword extends IOException { BadPassword() { super("password"); } }
    static final class Item { String name; long size; boolean enc; long off, csize, crc; int method, flags, time, aes, order; FileHeader rar; }

    final List<Item> items = new ArrayList<>();
    boolean solid;
    String pw;

    abstract void read(Item it, OutputStream out) throws Exception;

    synchronized void extract(Item it, OutputStream out) throws IOException {
        if (it.enc && (pw == null || pw.isEmpty())) throw new BadPassword();
        try { read(it, out); }
        catch (IOException e) { throw e; }
        catch (Exception e) { if (it.enc) throw new BadPassword(); throw new IOException(e); }
    }

    static Archives open(FileChannel ch, String pw) throws IOException {
        ByteBuffer h = at(ch, 0, (int) Math.min(8, ch.size()));
        if (h.limit() < 4) throw new IOException("empty");
        int m = h.getInt(0);
        Archives a = m == 0x21726152 ? new Rar(ch, pw) : new Zip(ch, pw);
        a.pw = pw;
        a.items.sort(Comparator.comparing((Item i) -> i.name, Archives::natural));
        return a;
    }

    static ByteBuffer at(FileChannel ch, long pos, int n) throws IOException {
        if (pos < 0 || n < 0 || pos + n > ch.size()) throw new EOFException();
        ByteBuffer b = ByteBuffer.allocate(n).order(ByteOrder.LITTLE_ENDIAN);
        while (b.hasRemaining()) if (ch.read(b, pos + b.position()) < 0) throw new EOFException();
        b.flip();
        return b;
    }

    /** ترتيب طبيعي: 2 قبل 10 */
    static int natural(String a, String b) {
        int i = 0, j = 0;
        while (i < a.length() && j < b.length()) {
            char x = a.charAt(i), y = b.charAt(j);
            if (Character.isDigit(x) && Character.isDigit(y)) {
                int s = i, t = j;
                while (s < a.length() && Character.digit(a.charAt(s), 10) == 0) s++;
                while (t < b.length() && Character.digit(b.charAt(t), 10) == 0) t++;
                int e = s, f = t;
                while (e < a.length() && Character.isDigit(a.charAt(e))) e++;
                while (f < b.length() && Character.isDigit(b.charAt(f))) f++;
                if (e - s != f - t) return (e - s) - (f - t);
                for (int k = 0; k < e - s; k++) { int d = Character.digit(a.charAt(s + k), 10) - Character.digit(b.charAt(t + k), 10); if (d != 0) return d; }
                i = e; j = f;
            } else {
                int d = x == y ? 0 : x == '/' ? -1 : y == '/' ? 1 : Character.toLowerCase(x) - Character.toLowerCase(y);
                if (d != 0) return d;
                i++; j++;
            }
        }
        int d = (a.length() - i) - (b.length() - j);
        return d != 0 ? d : a.compareTo(b);
    }

    // ---- ZIP ----
    static final class Zip extends Archives {
        private final FileChannel ch;

        Zip(FileChannel c, String p) throws IOException {
            ch = c;
            long size = ch.size();
            int n = (int) Math.min(size, 65557);
            ByteBuffer t = at(ch, size - n, n);
            int e = n - 22;
            while (e >= 0 && t.getInt(e) != 0x06054b50) e--;
            if (e < 0) throw new IOException("not an archive");
            long count = t.getShort(e + 10) & 0xffff, len = t.getInt(e + 12) & 0xffffffffL, off = t.getInt(e + 16) & 0xffffffffL, end = size - n + e;
            if ((count == 0xffff || len == 0xffffffffL || off == 0xffffffffL) && e >= 20 && t.getInt(e - 20) == 0x07064b50) {
                ByteBuffer z = at(ch, t.getLong(e - 12), 56);
                if (z.getInt(0) == 0x06064b50) { end = t.getLong(e - 12); count = z.getLong(32); len = z.getLong(40); off = z.getLong(48); }
            }
            if (len > (64 << 20) || len < 0 || count > 200000) throw new IOException("index");
            long shift = Math.max(0, end - len - off); // بيانات ملحقة قبل الأرشيف
            ByteBuffer d = at(ch, off + shift, (int) len);
            int q = 0;
            for (long k = 0; k < count && q + 46 <= d.limit() && d.getInt(q) == 0x02014b50; k++) {
                Item it = new Item();
                it.flags = d.getShort(q + 8) & 0xffff; it.method = d.getShort(q + 10) & 0xffff; it.time = d.getShort(q + 12) & 0xffff;
                it.crc = d.getInt(q + 16) & 0xffffffffL; it.csize = d.getInt(q + 20) & 0xffffffffL; it.size = d.getInt(q + 24) & 0xffffffffL;
                int nl = d.getShort(q + 28) & 0xffff, xl = d.getShort(q + 30) & 0xffff, cl = d.getShort(q + 32) & 0xffff;
                it.off = d.getInt(q + 42) & 0xffffffffL;
                byte[] nm = new byte[nl];
                for (int i = 0; i < nl; i++) nm[i] = d.get(q + 46 + i);
                it.name = name(nm, (it.flags & 0x800) != 0);
                for (int x = q + 46 + nl, xe = x + xl; x + 4 <= xe; ) {
                    int id = d.getShort(x) & 0xffff, sz = d.getShort(x + 2) & 0xffff, y = x + 4;
                    if (y + sz > xe) break;
                    if (id == 1) {
                        int g = y;
                        if (it.size == 0xffffffffL && g + 8 <= y + sz) { it.size = d.getLong(g); g += 8; }
                        if (it.csize == 0xffffffffL && g + 8 <= y + sz) { it.csize = d.getLong(g); g += 8; }
                        if (it.off == 0xffffffffL && g + 8 <= y + sz) it.off = d.getLong(g);
                    } else if (id == 0x9901 && sz >= 7) { it.aes = d.get(y + 4); it.method = it.method == 99 ? d.getShort(y + 5) & 0xffff : it.method; }
                    x = y + sz;
                }
                it.off += shift;
                it.enc = (it.flags & 1) != 0;
                it.order = items.size();
                if (!it.name.endsWith("/")) items.add(it);
                q += 46 + nl + xl + cl;
            }
        }

        private static String name(byte[] b, boolean utf) {
            try { return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b)).toString().replace('\\', '/'); }
            catch (CharacterCodingException e) { return new String(b, utf ? StandardCharsets.UTF_8 : Charset.forName("windows-1256")).replace('\\', '/'); }
        }

        @Override void read(Item it, OutputStream out) throws Exception {
            ByteBuffer l = at(ch, it.off, 30);
            if (l.getInt(0) != 0x04034b50) throw new IOException("entry");
            long p = it.off + 30 + (l.getShort(26) & 0xffff) + (l.getShort(28) & 0xffff);
            InputStream in = new BufferedInputStream(new Range(ch, p, it.csize), 65536);
            if (it.enc) in = it.aes > 0 ? aes(in, it) : new Crypto(in, pw, (it.flags & 8) != 0 ? it.time >> 8 : (int) (it.crc >> 24));
            if (it.method == 8) in = new InflaterInputStream(new SequenceInputStream(in, new ByteArrayInputStream(new byte[1])), new Inflater(true), 32768);
            else if (it.method != 0) throw new IOException("method " + it.method);
            CRC32 c = new CRC32();
            byte[] b = new byte[65536];
            long n = 0;
            try { for (int k; (k = in.read(b)) > 0; ) { c.update(b, 0, k); out.write(b, 0, k); n += k; } }
            catch (java.util.zip.ZipException e) { if (it.enc) throw new BadPassword(); throw e; }
            if (it.enc && it.aes == 0 && c.getValue() != it.crc) throw new BadPassword();
            if (n != it.size) throw new EOFException();
        }

        private InputStream aes(InputStream in, Item it) throws Exception {
            int kl = it.aes == 1 ? 16 : it.aes == 2 ? 24 : 32;
            byte[] salt = full(in, kl / 2), chk = full(in, 2), k = pbkdf(pw.getBytes(StandardCharsets.UTF_8), salt, 2 * kl + 2);
            if (k[2 * kl] != chk[0] || k[2 * kl + 1] != chk[1]) throw new BadPassword();
            Cipher c = Cipher.getInstance("AES/ECB/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k, 0, kl, "AES"));
            long left = it.csize - kl / 2 - 12;
            return new InputStream() { // عداد ZIP بترتيب معاكس لعداد أندرويد القياسي
                long n = left, ctr = 1; byte[] buf = new byte[0]; int at;
                boolean fill() throws IOException {
                    if (n <= 0) return false;
                    int m = (int) Math.min(n, 32768), bl = (m + 15) / 16;
                    byte[] d = full(in, m), ks = new byte[bl * 16];
                    for (int i = 0; i < bl; i++, ctr++) for (int j = 0; j < 8; j++) ks[i * 16 + j] = (byte) (ctr >>> (8 * j));
                    try { ks = c.doFinal(ks); } catch (Exception e) { throw new IOException(e); }
                    for (int i = 0; i < m; i++) d[i] ^= ks[i];
                    buf = d; at = 0; n -= m;
                    return true;
                }
                @Override public int read() throws IOException { return at < buf.length || fill() ? buf[at++] & 255 : -1; }
                @Override public int read(byte[] b, int o, int l) throws IOException { if (l == 0) return 0; if (at >= buf.length && !fill()) return -1; int m = Math.min(l, buf.length - at); System.arraycopy(buf, at, b, o, m); at += m; return m; }
            };
        }

        private static byte[] full(InputStream in, int n) throws IOException { byte[] b = new byte[n]; for (int o = 0, k; o < n; o += k) if ((k = in.read(b, o, n - o)) < 0) throw new EOFException(); return b; }

        private static byte[] pbkdf(byte[] pw, byte[] salt, int n) throws Exception {
            Mac m = Mac.getInstance("HmacSHA1");
            m.init(new SecretKeySpec(pw, "HmacSHA1"));
            byte[] out = new byte[n];
            for (int i = 1, o = 0; o < n; i++, o += 20) {
                m.update(salt);
                byte[] u = m.doFinal(new byte[]{0, 0, 0, (byte) i}), t = u.clone();
                for (int r = 1; r < 1000; r++) { u = m.doFinal(u); for (int j = 0; j < 20; j++) t[j] ^= u[j]; }
                System.arraycopy(t, 0, out, o, Math.min(20, n - o));
            }
            return out;
        }

        @Override public void close() throws IOException { ch.close(); }

        /** تشفير ZIP القديم */
        private static final class Crypto extends InputStream {
            private static final int[] T = new int[256];
            static { for (int n = 0; n < 256; n++) { int c = n; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c; } }
            private final InputStream in;
            private int a = 0x12345678, b = 0x23456789, c = 0x34567890;
            Crypto(InputStream in, String pw, int check) throws IOException {
                this.in = in;
                for (byte x : pw.getBytes(StandardCharsets.UTF_8)) key(x & 255);
                int last = 0;
                for (int i = 0; i < 12; i++) last = read();
                if (last != (check & 255)) throw new BadPassword();
            }
            private void key(int x) { a = T[(a ^ x) & 255] ^ (a >>> 8); b = (b + (a & 255)) * 134775813 + 1; c = T[(c ^ (b >>> 24)) & 255] ^ (c >>> 8); }
            private int dec(int x) { int t = (c | 2) & 0xffff, r = (x ^ ((t * (t ^ 1)) >>> 8)) & 255; key(r); return r; }
            @Override public int read() throws IOException { int x = in.read(); return x < 0 ? -1 : dec(x); }
            @Override public int read(byte[] d, int o, int l) throws IOException { int n = in.read(d, o, l); for (int i = 0; i < n; i++) d[o + i] = (byte) dec(d[o + i] & 255); return n; }
        }
    }

    private static final class Range extends InputStream {
        private final FileChannel ch; private long p; private final long end;
        Range(FileChannel c, long s, long n) { ch = c; p = s; end = s + n; }
        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int o, int l) throws IOException {
            if (l == 0) return 0;
            if (p >= end) return -1;
            int n = ch.read(ByteBuffer.wrap(b, o, (int) Math.min(l, end - p)), p);
            if (n > 0) p += n;
            return n;
        }
    }

    // ---- RAR ----
    static final class Rar extends Archives implements VolumeManager {
        private final FileChannel ch;
        private final Archive rar;

        Rar(FileChannel c, String p) throws IOException {
            ch = c;
            Archive a = null;
            try {
                a = new Archive(this, (UnrarCallback) null, p == null || p.isEmpty() ? null : p);
                List<FileHeader> hs = a.getFileHeaders();
                for (FileHeader h : hs) {
                    if (h == null || h.isDirectory()) continue;
                    if (h.isSplitBefore() || h.isSplitAfter()) throw new IOException("volumes");
                    Item it = new Item();
                    it.rar = h; it.name = h.getFileName().replace('\\', '/'); it.size = h.getFullUnpackSize(); it.enc = h.isEncrypted(); it.order = items.size();
                    solid |= h.isSolid();
                    items.add(it);
                }
                if (items.isEmpty() && a.isEncrypted()) throw new BadPassword();
            } catch (Exception e) {
                String n = e.getClass().getSimpleName() + e.getMessage();
                if (e instanceof IOException) throw (IOException) e;
                if (n.toLowerCase().contains("password") || n.contains("Encrypted") || n.contains("Crypt")) throw new BadPassword();
                throw new IOException(e);
            }
            rar = a;
        }

        @Override void read(Item it, OutputStream out) throws Exception { rar.extractFile(it.rar, out); }
        @Override public void close() throws IOException { try { rar.close(); } finally { ch.close(); } }

        @Override public Volume nextVolume(Archive a, Volume last) throws IOException {
            if (last != null) return null;
            final long len = ch.size();
            final SeekableReadOnlyByteChannel s = new SeekableReadOnlyByteChannel() {
                private long pos, base = -1; private ByteBuffer buf = ByteBuffer.allocate(0);
                private boolean load() throws IOException { // نافذة صغيرة تقلل القراءات المتقطعة
                    if (pos >= len) return false;
                    if (base >= 0 && pos >= base && pos < base + buf.limit()) return true;
                    ByteBuffer b = ByteBuffer.allocate((int) Math.min(65536, len - pos));
                    while (b.hasRemaining() && ch.read(b, pos + b.position()) > 0) { }
                    b.flip(); buf = b; base = pos;
                    return b.limit() > 0;
                }
                @Override public long getPosition() { return pos; }
                @Override public void setPosition(long p) { pos = p; }
                @Override public int read() throws IOException { return load() ? buf.get((int) (pos++ - base)) & 255 : -1; }
                @Override public int read(byte[] b, int o, int n) throws IOException {
                    if (n == 0) return 0;
                    if (n >= 65536) { int k = pos >= len ? -1 : ch.read(ByteBuffer.wrap(b, o, n), pos); if (k > 0) pos += k; return k; }
                    if (!load()) return -1;
                    int f = (int) (pos - base), k = Math.min(n, buf.limit() - f);
                    System.arraycopy(buf.array(), f, b, o, k);
                    pos += k;
                    return k;
                }
                @Override public int readFully(byte[] b, int n) throws IOException { int o = 0; for (int k; o < n && (k = read(b, o, n - o)) > 0; o += k) { } return o; }
                @Override public void close() { }
            };
            return new Volume() {
                @Override public SeekableReadOnlyByteChannel getChannel() { return s; }
                @Override public long getLength() { return len; }
                @Override public Archive getArchive() { return a; }
            };
        }
    }
}
