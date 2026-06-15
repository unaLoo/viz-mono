FROM ubuntu:22.04

RUN apt-get update && \
    apt-get install -y build-essential git libsqlite3-dev zlib1g-dev libprotobuf-dev protobuf-compiler

RUN git clone https://github.com/mapbox/tippecanoe.git /opt/tippecanoe

RUN cd /opt/tippecanoe && make -j && make install

WORKDIR /data
ENTRYPOINT ["tippecanoe"]