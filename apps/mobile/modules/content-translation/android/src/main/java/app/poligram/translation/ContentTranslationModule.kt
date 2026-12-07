package app.poligram.translation

import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ContentTranslationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PoligramContentTranslation")

    Function("supportsLanguage") { language: String ->
      TranslateLanguage.fromLanguageTag(language) != null
    }

    AsyncFunction("translate") { text: String, sourceHint: String?, target: String, promise: Promise ->
      val targetLanguage = TranslateLanguage.fromLanguageTag(target)
      if (targetLanguage == null || text.isBlank()) {
        promise.reject("TRANSLATION_UNAVAILABLE", "Unsupported language or empty text.", null)
        return@AsyncFunction
      }

      val identifier = LanguageIdentification.getClient()
      identifier.identifyLanguage(text).addOnCompleteListener { detection ->
        identifier.close()
        if (!detection.isSuccessful) {
          promise.reject("TRANSLATION_UNAVAILABLE", "Could not identify the language.", detection.exception)
          return@addOnCompleteListener
        }

        val language = if (detection.result == "und") sourceHint else detection.result
        val sourceLanguage = language?.let { TranslateLanguage.fromLanguageTag(it) }
        when {
          sourceLanguage == null -> promise.reject("TRANSLATION_UNAVAILABLE", "Unsupported source language.", null)
          sourceLanguage == targetLanguage -> promise.resolve(null)
          else -> translate(text, sourceLanguage, targetLanguage, promise)
        }
      }
    }
  }

  private fun translate(text: String, source: String, target: String, promise: Promise) {
    val translator = Translation.getClient(
      TranslatorOptions.Builder().setSourceLanguage(source).setTargetLanguage(target).build()
    )
    translator.downloadModelIfNeeded(DownloadConditions.Builder().build())
      .continueWithTask { download ->
        if (!download.isSuccessful) {
          throw download.exception ?: IllegalStateException("Could not download the translation model.")
        }
        translator.translate(text)
      }
      .addOnCompleteListener { result ->
        translator.close()
        if (result.isSuccessful) {
          promise.resolve(result.result)
        } else {
          promise.reject("TRANSLATION_UNAVAILABLE", "Could not translate the text.", result.exception)
        }
      }
  }
}
