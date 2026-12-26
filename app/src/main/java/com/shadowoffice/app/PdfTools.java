package com.shadowoffice.app;

import android.content.Context;

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.io.MemoryUsageSetting;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.PDPage;
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException;
import com.tom_roush.pdfbox.text.PDFTextStripper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** دمج وتقسيم PDF بدون تحويل الصفحات إلى صور، فيبقى النص والجودة كما هما */
final class PdfTools {
    interface Files { InputStream of(String id) throws IOException; }
    private static boolean ready;
    private static PDDocument cur;
    private static String curId;

    private static synchronized void init(Context c) { if (!ready) { PDFBoxResourceLoader.init(c.getApplicationContext()); ready = true; } }
    private static PDDocument load(Files files, String id) throws IOException { try (InputStream in = files.of(id)) { return PDDocument.load(in, MemoryUsageSetting.setupTempFileOnly()); } }

    /** parts: [{id, pages?: [0,1,…]}]. يرجع عدد الصفحات، أو ‎-2 لملف محمي، أو ‎-1 لخطأ */
    static int make(Context c, Files files, File to, String parts) {
        init(c);
        List<PDDocument> open = new ArrayList<>();
        try (PDDocument out = new PDDocument(MemoryUsageSetting.setupTempFileOnly())) {
            JSONArray a = new JSONArray(parts);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                PDDocument d = load(files, o.getString("id"));
                open.add(d);
                if (d.isEncrypted()) d.setAllSecurityToBeRemoved(true);
                JSONArray pages = o.optJSONArray("pages");
                int n = pages == null ? d.getNumberOfPages() : pages.length();
                for (int k = 0; k < n; k++) {
                    PDPage src = d.getPage(pages == null ? k : pages.getInt(k)), p = out.importPage(src);
                    p.setResources(src.getResources());
                    p.setMediaBox(src.getMediaBox());
                    p.setCropBox(src.getCropBox());
                    p.setRotation(src.getRotation());
                }
            }
            if (out.getNumberOfPages() == 0) return -1;
            out.save(to);
            return out.getNumberOfPages();
        } catch (InvalidPasswordException e) { return -2;
        } catch (Exception | OutOfMemoryError e) { to.delete(); return -1;
        } finally { for (PDDocument d : open) try { d.close(); } catch (Exception ignored) { } }
    }

    /** يبقى الملف مفتوحاً بين الصفحات حتى لا يُحلَّل الملف الكبير من جديد لكل صفحة */
    static synchronized String text(Context c, Files files, String id, int page) {
        init(c);
        try {
            if (!id.equals(curId)) { closeText(); cur = load(files, id); curId = id; }
            PDFTextStripper s = new PDFTextStripper();
            s.setSortByPosition(false);
            s.setStartPage(page + 1);
            s.setEndPage(page + 1);
            return s.getText(cur);
        } catch (Exception | OutOfMemoryError e) { closeText(); return ""; }
    }
    static synchronized void closeText() { if (cur != null) try { cur.close(); } catch (Exception ignored) { } cur = null; curId = null; }
}
