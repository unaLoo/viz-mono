set http_proxy=http://127.0.0.1:7890
set https_proxy=http://127.0.0.1:7890
docker build -t tippecanoe . ^
--build-arg HTTP_PROXY=http://host.docker.internal:7890 ^
--build-arg HTTPS_PROXY=http://host.docker.internal:7890