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
import java.util.ArrayList;
import java.util.List;

/** دمج وتقسيم PDF بدون تحويل الصفحات إلى صور، فيبقى النص والجودة كما هما */
final class PdfTools {
    interface Files { File of(String id); }
    private static boolean ready;

    private static synchronized void init(Context c) { if (!ready) { PDFBoxResourceLoader.init(c.getApplicationContext()); ready = true; } }

    /** parts: [{id, pages?: [0,1,…]}]. يرجع عدد الصفحات، أو ‎-2 لملف محمي، أو ‎-1 لخطأ */
    static int make(Context c, Files files, String outId, String parts) {
        init(c);
        List<PDDocument> open = new ArrayList<>();
        try (PDDocument out = new PDDocument(MemoryUsageSetting.setupTempFileOnly())) {
            JSONArray a = new JSONArray(parts);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                PDDocument d = PDDocument.load(files.of(o.getString("id")), MemoryUsageSetting.setupTempFileOnly());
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
            out.save(files.of(outId));
            return out.getNumberOfPages();
        } catch (InvalidPasswordException e) { return -2;
        } catch (Exception | OutOfMemoryError e) { files.of(outId).delete(); return -1;
        } finally { for (PDDocument d : open) try { d.close(); } catch (Exception ignored) { } }
    }

    static String text(Context c, File f, int page) {
        init(c);
        try (PDDocument d = PDDocument.load(f, MemoryUsageSetting.setupTempFileOnly())) {
            PDFTextStripper s = new PDFTextStripper();
            s.setSortByPosition(false);
            s.setStartPage(page + 1);
            s.setEndPage(page + 1);
            return s.getText(d);
        } catch (Exception | OutOfMemoryError e) { return ""; }
    }
}
