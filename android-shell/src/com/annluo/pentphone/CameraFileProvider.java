package com.annluo.pentphone;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Minimal FileProvider stand-in (no AndroidX in this shell).
 * Serves only files under cacheDir/camera/ so the system camera app can
 * write the captured photo into app-private storage. The photo is NOT
 * written to the system gallery; the web layer copies it into the
 * in-app album (IndexedDB) and the user exports it manually if wanted.
 */
public class CameraFileProvider extends ContentProvider {
    public static final String AUTHORITY = "com.annluo.pentphone.fileprovider";

    public static File cameraDir(android.content.Context ctx) {
        File dir = new File(ctx.getCacheDir(), "camera");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    public static Uri uriForFile(android.content.Context ctx, File file) {
        return new Uri.Builder()
                .scheme("content")
                .authority(ctx.getPackageName() + ".fileprovider")
                .appendPath(file.getParentFile() != null
                        && "update".equals(file.getParentFile().getName())
                        ? "update" : "camera")
                .appendPath(file.getName())
                .build();
    }

    private File fileForUri(Uri uri) {
        // Only a plain file name is accepted; no path traversal.
        String name = uri.getLastPathSegment();
        if (name == null || name.contains("/") || name.contains("..")) return null;
        // Update APKs live in cache/update/, camera shots in cache/camera/.
        if (name.toLowerCase().endsWith(".apk")) {
            File dir = new File(getContext().getCacheDir(), "update");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, name);
        }
        return new File(cameraDir(getContext()), name);
    }

    @Override
    public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = fileForUri(uri);
        if (file == null) throw new FileNotFoundException(uri.toString());
        int m;
        if ("r".equals(mode)) m = ParcelFileDescriptor.MODE_READ_ONLY;
        else if ("w".equals(mode) || "wt".equals(mode))
            m = ParcelFileDescriptor.MODE_WRITE_ONLY
                    | ParcelFileDescriptor.MODE_CREATE
                    | ParcelFileDescriptor.MODE_TRUNCATE;
        else m = ParcelFileDescriptor.MODE_READ_WRITE
                    | ParcelFileDescriptor.MODE_CREATE;
        return ParcelFileDescriptor.open(file, m);
    }

    @Override
    public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name != null && name.toLowerCase().endsWith(".apk"))
            return "application/vnd.android.package-archive";
        return "image/jpeg";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        File file = fileForUri(uri);
        MatrixCursor cursor = new MatrixCursor(
                new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        if (file != null) {
            cursor.addRow(new Object[]{file.getName(),
                    file.exists() ? file.length() : 0L});
        }
        return cursor;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) { return null; }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        File file = fileForUri(uri);
        return (file != null && file.delete()) ? 1 : 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection,
                      String[] selectionArgs) { return 0; }
}
