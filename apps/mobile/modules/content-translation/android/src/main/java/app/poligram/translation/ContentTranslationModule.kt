package app.poligram.translation

import android.icu.lang.UScript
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

      val scriptLanguage = sourceFromScript(text, sourceHint, targetLanguage)
      if (scriptLanguage != null) {
        translate(text, scriptLanguage, targetLanguage, promise)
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

  private fun sourceFromScript(text: String, sourceHint: String?, target: String): String? {
    // A short phrase in an Indic script can be outnumbered by English words or names.
    val nonLatinScript = text.asSequence()
      .filter(Char::isLetter)
      .map { UScript.getScript(it.code) }
      .filter { it != UScript.LATIN }
      .toSet()
      .singleOrNull() ?: return null

    val hintedLanguage = sourceHint?.let { TranslateLanguage.fromLanguageTag(it) }
    if (hintedLanguage != null && UScript.getCode(hintedLanguage)?.contains(nonLatinScript) == true) {
      return hintedLanguage.takeUnless { it == target }
    }

    // Assamese and Bengali share a script, while only Bengali has an on-device model.
    if (nonLatinScript == UScript.BENGALI || UScript.getCode(target)?.contains(UScript.LATIN) != true) {
      return null
    }
    return TranslateLanguage.getAllLanguages().singleOrNull {
      UScript.getCode(it)?.contains(nonLatinScript) == true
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
