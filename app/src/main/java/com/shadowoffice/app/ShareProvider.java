package com.shadowoffice.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;

/** يتيح للتطبيق الآخر قراءة الملف الذي اختار المستخدم مشاركته فقط */
public class ShareProvider extends ContentProvider {
    private File file(Uri u) throws FileNotFoundException {
        String n = u.getLastPathSegment();
        File f = n == null ? null : new File(new File(getContext().getCacheDir(), "share"), new File(n).getName());
        if (f == null || !f.isFile()) throw new FileNotFoundException();
        return f;
    }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        if (p == null) p = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(p, 1);
        try {
            File f = file(u);
            Object[] r = new Object[p.length];
            for (int i = 0; i < p.length; i++) r[i] = OpenableColumns.DISPLAY_NAME.equals(p[i]) ? f.getName() : OpenableColumns.SIZE.equals(p[i]) ? (Object) f.length() : null;
            c.addRow(r);
        } catch (FileNotFoundException ignored) { }
        return c;
    }
    @Override public String getType(Uri u) {
        String n = u.getLastPathSegment(), e = n == null ? "" : n.substring(n.lastIndexOf('.') + 1), m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(e.toLowerCase());
        return m == null ? "application/octet-stream" : m;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
