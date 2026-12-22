# -*- coding: utf-8 -*-
# Загрузка сайта на Vercel без установки Node.js.
# Запуск:  ruby build/deploy.rb
# Скрипт спросит токен Vercel (создать: https://vercel.com/account/tokens).
# Токен не сохраняется и не выводится на экран.
require 'net/http'
require 'json'
require 'digest'
require 'io/console'

ROOT = File.expand_path('..', __dir__)
PROJECT = 'zagorodom66'
SKIP = %w[dist/ build/ .claude/ README.md .DS_Store .git/ .vercel/]

token = ENV['VERCEL_TOKEN']
if token.nil? || token.empty?
  print 'Вставьте токен Vercel и нажмите Enter (символы не отображаются): '
  token = STDIN.noecho(&:gets).to_s.strip
  puts
end
abort 'Токен не введён.' if token.empty?

API = URI('https://api.vercel.com')
HTTP = Net::HTTP.start(API.host, API.port, use_ssl: true, read_timeout: 120)

def request(req, token)
  req['Authorization'] = "Bearer #{token}"
  res = HTTP.request(req)
  body = res.body.to_s.empty? ? {} : JSON.parse(res.body)
  [res.code.to_i, body]
end

# 1. Собираем файлы
files = Dir.glob('**/*', File::FNM_DOTMATCH, base: ROOT).select do |rel|
  path = File.join(ROOT, rel)
  File.file?(path) && SKIP.none? { |s| rel.start_with?(s) || File.basename(rel) == s }
end.sort
puts "Файлов для загрузки: #{files.size}"

# 2. Загружаем каждый файл
manifest = files.each_with_index.map do |rel, i|
  data = File.binread(File.join(ROOT, rel))
  sha = Digest::SHA1.hexdigest(data)
  req = Net::HTTP::Post.new('/v2/files')
  req['Content-Type'] = 'application/octet-stream'
  req['x-vercel-digest'] = sha
  req.body = data
  code, body = request(req, token)
  abort "\nОшибка при загрузке #{rel}: #{code} #{body.dig('error', 'message')}" unless [200, 201].include?(code)
  print "\r  загружено #{i + 1}/#{files.size}"
  { file: rel, sha: sha, size: data.bytesize }
end
puts

# 3. Создаём продакшн-деплой
req = Net::HTTP::Post.new('/v13/deployments?skipAutoDetectionConfirmation=1')
req['Content-Type'] = 'application/json'
req.body = JSON.generate(
  name: PROJECT,
  files: manifest,
  target: 'production',
  projectSettings: { framework: nil, buildCommand: nil, installCommand: nil, outputDirectory: nil }
)
code, dep = request(req, token)
abort "Ошибка создания деплоя: #{code} #{dep.dig('error', 'message')}" unless [200, 201].include?(code)

# 4. Ждём готовности
id = dep['id']
state = dep['readyState']
40.times do
  break if %w[READY ERROR CANCELED].include?(state)
  sleep 3
  _, dep = request(Net::HTTP::Get.new("/v13/deployments/#{id}"), token)
  state = dep['readyState']
  print "\r  статус: #{state}      "
end
puts
abort "Деплой завершился со статусом #{state}" unless state == 'READY'

aliases = Array(dep['alias'])
puts 'Готово! Сайт опубликован:'
(aliases.empty? ? [dep['url']] : aliases).each { |u| puts "  https://#{u}" }
