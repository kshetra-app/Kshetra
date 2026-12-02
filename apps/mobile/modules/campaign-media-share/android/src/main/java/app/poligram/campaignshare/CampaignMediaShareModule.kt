package app.poligram.campaignshare

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class CampaignMediaShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CampaignMediaShare")

    AsyncFunction("share") { fileUrl: String, mimeType: String, text: String ->
      val context = appContext.reactContext ?: error("Application is unavailable")
      val source = Uri.parse(fileUrl)
      require(source.scheme == "file") { "The attachment must be a local file" }
      require(mimeType.startsWith("image/") || mimeType.startsWith("video/")) {
        "The attachment must be a photo or video"
      }
      val file = File(requireNotNull(source.path)).canonicalFile
      val cachePath = context.cacheDir.canonicalPath + File.separator
      require(file.path.startsWith(cachePath) && file.isFile && file.canRead()) {
        "The attachment is not available in the app's media cache"
      }

      val mediaUri = FileProvider.getUriForFile(
        context,
        context.packageName + ".SharingFileProvider",
        file
      )
      val send = Intent(Intent.ACTION_SEND).apply {
        setTypeAndNormalize(mimeType)
        putExtra(Intent.EXTRA_STREAM, mediaUri)
        putExtra(Intent.EXTRA_TEXT, text)
        clipData = ClipData.newUri(context.contentResolver, "Campaign media", mediaUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      appContext.throwingActivity.startActivity(Intent.createChooser(send, null))
    }.runOnQueue(Queues.MAIN)
  }
}
