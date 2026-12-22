# -*- coding: utf-8 -*-
# Сборка сайта: ruby build/build.rb
# Генерирует index.html (русский), en/index.html (английский) и sitemap.xml
require 'erb'
require 'json'
require 'fileutils'
require 'date'
require_relative 'content'

ROOT = File.expand_path('..', __dir__)
TEMPLATE = ERB.new(File.read(File.join(__dir__, 'template.html.erb'), encoding: 'UTF-8'), nil, '-')

class Page
  include ERB::Util

  def initialize(lang)
    @t = T[lang]
    @other = T[lang == "ru" ? "en" : "ru"]
  end

  def render
    t = @t
    other = @other
    a = t[:asset]
    url = "#{SITE[:domain]}/#{t[:path]}"
    ver = Time.now.strftime('%Y%m%d%H%M')
    total = GALLERY.sum { |_, n| n }
    schema_json = JSON.pretty_generate(schema(t, url))
    calc_i18n = t.select { |k, _| %i[nights calc_weekday calc_weekend calc_peak calc_extra calc_sauna calc_hour calc_vat calc_err wa_msg yes no locale_num].include?(k) }
    TEMPLATE.result(binding)
  end

  # 12000 -> "12 000" (неразрывный пробел)
  def fmt(n)
    n.to_s.reverse.scan(/\d{1,3}/).join("\u00a0").reverse
  end

  private

  def schema(t, url)
    images = %w[house.webp terrace.jpg bedroom.jpg].map { |f| "#{SITE[:domain]}/assets/img/#{f}" } +
             %w[vat-02 sauna-01 living-01 bbq-01].map { |f| "#{SITE[:domain]}/assets/img/gallery/#{f}.webp" }
    {
      '@context' => 'https://schema.org',
      '@graph' => [
        {
          '@type' => 'LodgingBusiness',
          '@id' => "#{SITE[:domain]}/#lodging",
          'name' => "#{t[:logo_name]} 66 (Za_gorodom66)",
          'alternateName' => 'Za_gorodom66',
          'description' => t[:schema_desc],
          'url' => url,
          'telephone' => SITE[:phone],
          'image' => images,
          'logo' => "#{SITE[:domain]}/assets/icon-512.png",
          'inLanguage' => t[:lang],
          'numberOfRooms' => 2,
          'petsAllowed' => false,
          'checkinTime' => SITE[:checkin],
          'checkoutTime' => SITE[:checkout],
          'priceRange' => "#{fmt(SITE[:price_weekday])}-#{fmt(SITE[:price_peak])} ₽",
          'currenciesAccepted' => 'RUB',
          'address' => {
            '@type' => 'PostalAddress',
            'streetAddress' => t[:lang] == 'en' ? 'SNT Mednaya Gorka, 28' : SITE[:locality],
            'addressLocality' => t[:lang] == 'en' ? 'Yekaterinburg' : SITE[:city],
            'addressRegion' => t[:lang] == 'en' ? 'Sverdlovsk Oblast' : SITE[:region],
            'addressCountry' => 'RU'
          },
          'geo' => { '@type' => 'GeoCoordinates', 'latitude' => SITE[:lat], 'longitude' => SITE[:lon] },
          'hasMap' => SITE[:yandex_maps],
          'areaServed' => t[:lang] == 'en' ? 'Yekaterinburg' : SITE[:city],
          'makesOffer' => t[:price_cards].map do |name, price, _|
            { '@type' => 'Offer', 'name' => name,
              'priceSpecification' => { '@type' => 'UnitPriceSpecification', 'price' => price, 'priceCurrency' => 'RUB', 'unitText' => 'DAY' } }
          end,
          'amenityFeature' => (t[:features].map { |_, name, _| name } + ['Wi-Fi']).map { |name| { '@type' => 'LocationFeatureSpecification', 'name' => name, 'value' => true } },
          'sameAs' => [SITE[:vk], SITE[:telegram_channel], SITE[:yandex_maps], SITE[:gis]],
          'potentialAction' => { '@type' => 'ReserveAction', 'target' => SITE[:booking] }
        }.reject { |_, v| v.nil? },
        {
          '@type' => 'WebSite',
          '@id' => "#{SITE[:domain]}/#website",
          'url' => "#{SITE[:domain]}/",
          'name' => "#{t[:logo_name]} 66",
          'inLanguage' => %w[ru en]
        },
        {
          '@type' => 'FAQPage',
          'inLanguage' => t[:lang],
          'mainEntity' => t[:faq].map do |q, ans|
            { '@type' => 'Question', 'name' => q, 'acceptedAnswer' => { '@type' => 'Answer', 'text' => ans } }
          end
        }
      ]
    }
  end
end

%w[ru en].each do |lang|
  out = File.join(ROOT, T[lang][:path], 'index.html')
  FileUtils.mkdir_p(File.dirname(out))
  File.write(out, Page.new(lang).render)
  puts "✓ #{out.sub(ROOT + '/', '')}"
end

today = Date.today.iso8601
alts = %(    <xhtml:link rel="alternate" hreflang="ru" href="#{SITE[:domain]}/"/>
    <xhtml:link rel="alternate" hreflang="en" href="#{SITE[:domain]}/en/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="#{SITE[:domain]}/"/>)
images = GALLERY.flat_map { |cat, n| (1..n).map { |k| format('%s/assets/img/gallery/%s-%02d.webp', SITE[:domain], cat, k) } }
image_xml = (["#{SITE[:domain]}/assets/img/house.webp", "#{SITE[:domain]}/assets/img/terrace.jpg"] + images)
            .map { |u| "    <image:image><image:loc>#{u}</image:loc></image:image>" }.join("\n")
sitemap = <<~XML
  <?xml version="1.0" encoding="UTF-8"?>
  <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
    <url>
      <loc>#{SITE[:domain]}/</loc>
      <lastmod>#{today}</lastmod>
      <changefreq>weekly</changefreq>
      <priority>1.0</priority>
  #{alts}
  #{image_xml}
    </url>
    <url>
      <loc>#{SITE[:domain]}/en/</loc>
      <lastmod>#{today}</lastmod>
      <changefreq>weekly</changefreq>
      <priority>0.8</priority>
  #{alts}
    </url>
  </urlset>
XML
File.write(File.join(ROOT, 'sitemap.xml'), sitemap)
puts '✓ sitemap.xml'
